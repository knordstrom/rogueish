import { DEFAULT_LEASE_TTL_MS } from "@rogueish/shared";
import type { GameLimits, LeaseInfo, ListGamesResponse, SlotSummary } from "@rogueish/shared";
import { createGame } from "../engine/game";
import type { GameState } from "../engine/game";
import type { CharacterCreationInput } from "../engine/creation";
import { createRunSummary } from "../engine/runSummary";
import type { RunSummary } from "../engine/runSummary";
import { isSaveApiError } from "./api";
import type { RemoteApi } from "./api";
import {
  clearActiveSlotId,
  generatePlayerKey,
  loadActiveSlotId,
  loadPlayerKey,
  newIdempotencyKey,
  resolveClientInstanceId,
  storeActiveSlotId,
  storePlayerKey,
} from "./identity";
import {
  clearLocalGame,
  clearLocalSyncCache,
  clearLocalTail,
  loadLocalSave,
  loadLocalTail,
  saveLocalConfirmed,
  saveLocalTail,
} from "./localSave";
import type { CachedSnapshot } from "./localSave";
import { createSave, parseSave } from "./saveFormat";
import type { CurrentSave } from "./saveFormat";

const AUTOSAVE_DELAY_MS = 300;

export type RemoteSaveStatus = "connecting" | "saved" | "saving" | "paused" | "offline";

export interface RemoteSaveState {
  game: GameState | null;
  slots: SlotSummary[];
  lease: LeaseInfo | null;
  activeSlotId: string | null;
  activeLabel: string | null;
  revision: number | null;
  fencingToken: number | null;
  limits: GameLimits | null;
  playerKey: string;
  clientInstanceId: string;
  status: RemoteSaveStatus;
  pauseReason: string | null;
  busy: boolean;
  gamesOpen: boolean;
  error: string | null;
  tail: CachedSnapshot | null;
  legacyImportAvailable: boolean;
  connected: boolean;
  runSummary: RunSummary | null;
}

export interface RemoteSaveOptions {
  api: RemoteApi;
  createSeed: () => number;
}

interface FailedSave {
  key: string;
  game: GameState;
  revision: number;
  fencingToken: number;
}

const INITIAL_STATE: RemoteSaveState = {
  game: null,
  slots: [],
  lease: null,
  activeSlotId: null,
  activeLabel: null,
  revision: null,
  fencingToken: null,
  limits: null,
  playerKey: "",
  clientInstanceId: "",
  status: "connecting",
  pauseReason: null,
  busy: false,
  gamesOpen: false,
  error: null,
  tail: null,
  legacyImportAvailable: false,
  connected: false,
  runSummary: null,
};

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }

  return "The save service could not complete that request.";
}

function pauseWorthy(error: unknown): boolean {
  if (!isSaveApiError(error)) {
    return true;
  }

  return (
    error.code === "network_error" ||
    error.code === "timeout" ||
    error.code === "lease_required" ||
    error.code === "revision_conflict" ||
    error.statusCode >= 500
  );
}

export class RemoteSaveController {
  private readonly api: RemoteApi;
  private readonly createSeed: () => number;
  private readonly listeners = new Set<() => void>();
  private state: RemoteSaveState = { ...INITIAL_STATE };
  private started = false;
  private stopped = false;
  private connecting = false;
  private actionLock = false;
  private activeEpoch = 0;
  private dirtyGame: GameState | null = null;
  private failedSave: FailedSave | null = null;
  private savePromise: Promise<void> | null = null;
  private saveTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private heartbeatInFlight = false;
  private deathInProgress = false;

  constructor(options: RemoteSaveOptions) {
    this.api = options.api;
    this.createSeed = options.createSeed;
    const playerKey = loadPlayerKey();
    if (playerKey) {
      this.state = { ...this.state, playerKey };
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): RemoteSaveState => this.state;

  start(): void {
    if (this.started || this.stopped) {
      return;
    }

    this.started = true;
    void this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.activeEpoch += 1;
    this.clearSaveTimer();
    this.stopHeartbeat();
    this.listeners.clear();
  }

  private update(patch: Partial<RemoteSaveState>): void {
    if (this.stopped) {
      return;
    }

    this.state = { ...this.state, ...patch };

    for (const listener of this.listeners) {
      listener();
    }
  }

  private upsertSlot(slot: SlotSummary): void {
    const found = this.state.slots.some((existing) => existing.id === slot.id);
    this.update({
      slots: found
        ? this.state.slots.map((existing) => (existing.id === slot.id ? slot : existing))
        : [slot, ...this.state.slots],
    });
  }

  private async connect(): Promise<void> {
    if (this.connecting || this.stopped) {
      return;
    }

    this.connecting = true;
    this.update({ status: "connecting", connected: false, error: null });

    try {
      const instance = await resolveClientInstanceId();

      if (this.stopped) {
        return;
      }

      let key = loadPlayerKey();
      let freshPlayer = false;

      if (!key) {
        key = generatePlayerKey();
        storePlayerKey(key);
        freshPlayer = true;
      }

      this.update({ playerKey: key, clientInstanceId: instance });

      let list: ListGamesResponse;

      if (freshPlayer) {
        await this.api.registerPlayer(key);
        list = await this.api.getGames();
      } else {
        try {
          list = await this.api.getGames();
        } catch (error) {
          if (isSaveApiError(error) && error.statusCode === 401) {
            await this.api.registerPlayer(key);
            list = await this.api.getGames();
          } else {
            throw error;
          }
        }
      }

      if (this.stopped) {
        return;
      }

      const [legacy, tail] = await Promise.all([loadLocalSave(), loadLocalTail()]);

      if (this.stopped) {
        return;
      }

      this.update({
        slots: list.slots,
        lease: list.lease,
        limits: list.limits,
        tail,
        legacyImportAvailable: legacy !== null,
        connected: true,
        status: "saved",
      });

      let importedSlotId: string | null = null;

      if (list.slots.length === 0 && legacy && !tail) {
        try {
          const created = await this.api.createGame("Imported local run", legacy);
          importedSlotId = created.slot.id;
          await clearLocalGame();
          this.update({ legacyImportAvailable: false });
          list = await this.api.getGames();
          this.update({
            slots: list.slots,
            lease: list.lease,
            limits: list.limits,
          });
        } catch (error) {
          this.update({ error: errorMessage(error) });
        }
      }

      if (this.stopped) {
        return;
      }

      const lease = list.lease;
      let activeId: string | null = null;
      let blockedByLease = false;

      if (lease && lease.clientInstanceId !== instance) {
        blockedByLease = true;
      } else if (lease) {
        activeId = list.slots.some((slot) => slot.id === lease.slotId) ? lease.slotId : null;
      }

      if (!activeId && !blockedByLease) {
        const stored = loadActiveSlotId();

        if (stored && list.slots.some((slot) => slot.id === stored)) {
          activeId = stored;
        }

        if (!activeId && importedSlotId) {
          activeId = importedSlotId;
        }
      }

      if (blockedByLease) {
        this.update({
          error: "This player is already playing in another tab or browser.",
          gamesOpen: true,
        });
        return;
      }

      if (activeId) {
        try {
          await this.resumeSlot(activeId);
        } catch (error) {
          this.update({
            error: errorMessage(error),
            gamesOpen: true,
          });
        }
      } else {
        this.update({
          gamesOpen: list.slots.length > 0 && !tail,
        });
      }
    } catch (error) {
      if (!this.stopped) {
        this.update({
          status: "offline",
          connected: false,
          error: errorMessage(error),
        });
      }
    } finally {
      this.connecting = false;
    }
  }

  reconnect(): void {
    if (this.connecting || this.stopped || this.state.busy) {
      return;
    }

    if (this.state.status !== "offline" && this.state.connected) {
      return;
    }

    void this.connect();
  }

  openGames(): void {
    this.update({ gamesOpen: true, error: null });
  }

  closeGames(): void {
    if (!this.state.busy) {
      this.update({ gamesOpen: false });
    }
  }

  applyGame(updater: (current: GameState) => GameState): void {
    if (
      !this.state.game ||
      !this.state.activeSlotId ||
      this.state.status === "paused" ||
      this.state.busy ||
      this.state.gamesOpen ||
      this.state.tail
    ) {
      return;
    }

    const next = updater(this.state.game);

    if (next === this.state.game) {
      return;
    }

    if (next.character.hp <= 0 || next.ending !== null) {
      this.update({ game: next });
      void this.finishDeadRun(next);
      return;
    }

    this.dirtyGame = next;
    this.update({ game: next, status: "saving" });
    void saveLocalTail(this.state.activeSlotId, this.state.revision ?? 0, next);
    this.scheduleSave();
  }

  private async finishDeadRun(game: GameState): Promise<void> {
    if (this.deathInProgress) {
      return;
    }

    this.deathInProgress = true;
    this.actionLock = true;
    this.clearSaveTimer();
    this.stopHeartbeat();
    this.dirtyGame = null;
    this.update({ game, busy: true, error: null });

    if (this.savePromise) {
      await this.savePromise;
    }

    const summary = createRunSummary(game, this.state.activeLabel ?? "Run");
    const slotId = this.state.activeSlotId;
    const revision = this.state.revision;
    const token = this.state.fencingToken;
    let failure: string | null = null;

    if (slotId !== null && revision !== null) {
      try {
        await this.api.deleteGame(slotId, {
          expectedRevision: revision,
          clientInstanceId: this.state.clientInstanceId,
          ...(token === null ? {} : { fencingToken: token }),
        });
      } catch (error) {
        if (!(isSaveApiError(error) && error.statusCode === 404)) {
          failure = errorMessage(error);
        }
      }
    }

    if (failure === null) {
      this.activeEpoch += 1;
      clearActiveSlotId();
      await clearLocalSyncCache();
      this.failedSave = null;
      this.update({
        game: null,
        activeSlotId: null,
        activeLabel: null,
        revision: null,
        fencingToken: null,
        lease: null,
        slots:
          slotId === null
            ? this.state.slots
            : this.state.slots.filter((slot) => slot.id !== slotId),
        runSummary: summary,
        busy: false,
        status: "saved",
        pauseReason: null,
        error: null,
        gamesOpen: false,
      });
    } else {
      this.update({
        runSummary: summary,
        busy: false,
        error: failure,
      });
    }

    this.actionLock = false;
    this.deathInProgress = false;
  }

  dismissRunSummary(): void {
    if (this.state.runSummary) {
      this.update({ runSummary: null, gamesOpen: true });
    }
  }

  private clearSaveTimer(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
  }

  private scheduleSave(): void {
    if (this.stopped || this.actionLock || this.state.status === "paused") {
      return;
    }

    this.clearSaveTimer();
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.flushSave();
    }, AUTOSAVE_DELAY_MS);
  }

  private async flushSave(): Promise<void> {
    if (
      this.stopped ||
      this.actionLock ||
      this.state.status === "paused" ||
      this.state.status === "offline"
    ) {
      return;
    }

    if (this.savePromise) {
      await this.savePromise;
      return;
    }

    const run = this.saveLoop();
    this.savePromise = run;

    try {
      await run;
    } finally {
      this.savePromise = null;
    }
  }

  private async saveLoop(): Promise<void> {
    while (
      !this.stopped &&
      !this.actionLock &&
      this.state.status !== "paused" &&
      this.state.status !== "offline"
    ) {
      const game = this.dirtyGame;

      if (!game) {
        return;
      }

      await this.performSave(game);

      if (this.dirtyGame === game) {
        return;
      }
    }
  }

  private async performSave(game: GameState): Promise<void> {
    const slotId = this.state.activeSlotId;
    const revision = this.state.revision;
    const fencingToken = this.state.fencingToken;
    const instance = this.state.clientInstanceId;

    if (slotId === null || revision === null || fencingToken === null || instance.length === 0) {
      return;
    }

    const epoch = this.activeEpoch;
    const save = createSave(game);
    const prior =
      this.failedSave && this.failedSave.game === game && this.failedSave.revision === revision
        ? this.failedSave
        : null;
    const key = prior?.key ?? newIdempotencyKey();

    this.update({ status: "saving" });

    try {
      const response = await this.api.saveGame(
        slotId,
        {
          expectedRevision: revision,
          fencingToken,
          clientInstanceId: instance,
          snapshot: save,
        },
        key,
      );

      if (this.stopped || this.activeEpoch !== epoch) {
        return;
      }

      const newer = this.dirtyGame !== null && this.dirtyGame !== game;
      this.failedSave = null;
      if (!newer) {
        this.dirtyGame = null;
      }

      this.upsertSlot(response.slot);
      this.update({
        revision: response.slot.revision,
        status: newer ? "saving" : "saved",
        pauseReason: null,
      });
      await saveLocalConfirmed(slotId, response.slot.revision, save, !newer);
    } catch (error) {
      if (this.stopped || this.activeEpoch !== epoch) {
        return;
      }

      this.failedSave = { key, game, revision, fencingToken };
      this.pause(error);
    }
  }

  private pause(error: unknown): void {
    this.stopHeartbeat();
    this.clearSaveTimer();
    this.update({
      status: "paused",
      pauseReason: errorMessage(error),
    });
  }

  private handleActionError(error: unknown): void {
    if (pauseWorthy(error)) {
      this.pause(error);
    } else {
      this.update({ error: errorMessage(error) });
    }
  }

  private async beginAction(): Promise<boolean> {
    if (
      this.state.busy ||
      this.state.status === "paused" ||
      this.state.status === "connecting" ||
      this.state.status === "offline"
    ) {
      return false;
    }

    this.actionLock = true;
    this.clearSaveTimer();
    this.stopHeartbeat();
    this.update({ busy: true, error: null });

    if (this.savePromise) {
      await this.savePromise;
    }

    if (this.stopped) {
      this.actionLock = false;
      return false;
    }

    if ((this.state.status as RemoteSaveStatus) === "paused") {
      this.actionLock = false;
      this.update({ busy: false });
      return false;
    }

    return true;
  }

  private finishAction(): void {
    this.actionLock = false;
    this.update({ busy: false });

    if (this.stopped || this.state.status === "paused" || this.state.status === "offline") {
      return;
    }

    if (this.state.activeSlotId) {
      this.startHeartbeat();
    }

    if (this.dirtyGame) {
      this.scheduleSave();
    }
  }

  private async resumeSlot(slotId: string): Promise<void> {
    const leased = await this.api.leaseGame(slotId, {
      action: "acquire",
      clientInstanceId: this.state.clientInstanceId,
    });

    if (!leased.lease) {
      throw new Error("The save service did not issue a play lease.");
    }

    const loaded = await this.api.loadGame(slotId);
    const parsed = parseSave(loaded.snapshot);

    if (!parsed.ok) {
      throw new Error("The saved game is invalid.");
    }

    this.activate(loaded.slot, parsed.save, parsed.save.game, leased.lease, false);

    if (parsed.save.game.ending !== null || parsed.save.game.character.hp <= 0) {
      await this.finishDeadRun(parsed.save.game);
    }
  }

  private activate(
    slot: SlotSummary,
    save: CurrentSave,
    game: GameState,
    lease: LeaseInfo,
    clearTail: boolean,
  ): void {
    this.activeEpoch += 1;
    this.clearSaveTimer();
    this.stopHeartbeat();
    this.dirtyGame = null;
    this.failedSave = null;
    storeActiveSlotId(slot.id);
    this.upsertSlot({ ...slot, leased: true });
    this.update({
      activeSlotId: slot.id,
      activeLabel: slot.label,
      revision: slot.revision,
      fencingToken: lease.fencingToken,
      lease,
      game,
      status: "saved",
      pauseReason: null,
      error: null,
      connected: true,
      gamesOpen: false,
      runSummary: null,
    });
    void saveLocalConfirmed(slot.id, slot.revision, save, clearTail);
    this.startHeartbeat();
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();

    if (
      this.stopped ||
      !this.state.activeSlotId ||
      this.state.status === "paused" ||
      this.state.status === "offline"
    ) {
      return;
    }

    const ttl = this.state.limits?.leaseTtlMs ?? DEFAULT_LEASE_TTL_MS;
    const interval = Math.max(1500, Math.floor(ttl / 3));

    const schedule = () => {
      this.heartbeatTimer = window.setTimeout(() => {
        this.heartbeatTimer = null;
        void this.heartbeat();
        schedule();
      }, interval);
    };

    schedule();
  }

  private async heartbeat(): Promise<void> {
    if (
      this.heartbeatInFlight ||
      this.stopped ||
      !this.state.activeSlotId ||
      this.state.status === "paused" ||
      this.state.status === "offline"
    ) {
      return;
    }

    const epoch = this.activeEpoch;
    const slotId = this.state.activeSlotId;
    const token = this.state.fencingToken;
    const instance = this.state.clientInstanceId;

    if (token === null) {
      return;
    }

    this.heartbeatInFlight = true;

    try {
      const response = await this.api.leaseGame(slotId, {
        action: "heartbeat",
        clientInstanceId: instance,
        fencingToken: token,
      });

      if (this.stopped || this.activeEpoch !== epoch || !response.lease) {
        return;
      }

      this.update({ lease: response.lease });
    } catch (error) {
      if (this.stopped || this.activeEpoch !== epoch) {
        return;
      }

      this.pause(error);
    } finally {
      this.heartbeatInFlight = false;
    }
  }

  async resume(): Promise<void> {
    if (this.state.status !== "paused" || this.state.busy) {
      return;
    }

    const slotId = this.state.activeSlotId;

    if (!slotId) {
      return;
    }

    this.update({ busy: true, error: null });

    try {
      const leased = await this.api.leaseGame(slotId, {
        action: "acquire",
        clientInstanceId: this.state.clientInstanceId,
      });

      if (!leased.lease) {
        throw new Error("The save service did not issue a play lease.");
      }

      this.update({
        fencingToken: leased.lease.fencingToken,
        lease: leased.lease,
      });

      if (this.dirtyGame === null && this.state.game) {
        this.dirtyGame = this.state.game;
      }

      this.update({ status: "saving", pauseReason: null });
      await this.flushSave();
    } catch (error) {
      this.pause(error);
    } finally {
      this.update({ busy: false });

      if (this.state.status !== "paused" && this.state.activeSlotId) {
        this.startHeartbeat();
      }
    }
  }

  async saveNow(): Promise<void> {
    if (this.state.busy) {
      return;
    }

    if (this.state.status === "paused") {
      await this.resume();
      return;
    }

    if (!this.state.activeSlotId || !this.state.game) {
      return;
    }

    this.clearSaveTimer();

    if (this.dirtyGame === null) {
      this.dirtyGame = this.state.game;
    }

    this.update({ status: "saving" });
    await this.flushSave();
  }

  async createNewGame(creation?: CharacterCreationInput, seed?: number): Promise<void> {
    if (!(await this.beginAction())) {
      return;
    }

    try {
      const nextGame = createGame(seed ?? this.createSeed(), creation);
      const nextSave = createSave(nextGame);
      const label = creation ? creation.name : `Run ${this.state.slots.length + 1}`;
      const created = await this.api.createGame(label, nextSave);
      let lease: LeaseInfo;
      let savedSource: SlotSummary | null = null;
      let target: SlotSummary;

      if (this.state.activeSlotId && this.state.game) {
        const switched = await this.api.switchGame(created.slot.id, {
          fromSlotId: this.state.activeSlotId,
          expectedRevision: this.state.revision ?? 0,
          fencingToken: this.state.fencingToken ?? 0,
          clientInstanceId: this.state.clientInstanceId,
          snapshot: createSave(this.state.game),
        });
        lease = switched.lease;
        savedSource = switched.savedSlot;
        target = switched.targetSlot;
      } else {
        const switched = await this.api.switchGame(created.slot.id, {
          fromSlotId: null,
          clientInstanceId: this.state.clientInstanceId,
        });
        lease = switched.lease;
        target = switched.targetSlot;
      }

      if (savedSource) {
        this.upsertSlot(savedSource);
      }

      this.activate(target, nextSave, nextGame, lease, true);
    } catch (error) {
      this.handleActionError(error);
    } finally {
      this.finishAction();
    }
  }

  async playSlot(slotId: string, takeover = false): Promise<void> {
    if (this.state.activeSlotId === slotId) {
      this.update({ gamesOpen: false });
      return;
    }

    if (!(await this.beginAction())) {
      return;
    }

    try {
      let target: SlotSummary | null = null;
      let lease: LeaseInfo;
      let savedSource: SlotSummary | null = null;

      if (this.state.activeSlotId && this.state.game) {
        const switched = await this.api.switchGame(slotId, {
          fromSlotId: this.state.activeSlotId,
          expectedRevision: this.state.revision ?? 0,
          fencingToken: this.state.fencingToken ?? 0,
          clientInstanceId: this.state.clientInstanceId,
          snapshot: createSave(this.state.game),
        });
        lease = switched.lease;
        savedSource = switched.savedSlot;
        target = switched.targetSlot;
      } else {
        const leased = await this.api.leaseGame(slotId, {
          action: takeover ? "takeover" : "acquire",
          clientInstanceId: this.state.clientInstanceId,
        });

        if (!leased.lease) {
          throw new Error("The save service did not issue a play lease.");
        }

        lease = leased.lease;
      }

      const loaded = await this.api.loadGame(slotId);
      const parsed = parseSave(loaded.snapshot);

      if (!parsed.ok) {
        throw new Error("The saved game is invalid.");
      }

      if (savedSource) {
        this.upsertSlot(savedSource);
      }

      this.activate(target ?? loaded.slot, parsed.save, parsed.save.game, lease, true);

      if (parsed.save.game.ending !== null || parsed.save.game.character.hp <= 0) {
        await this.finishDeadRun(parsed.save.game);
      }
    } catch (error) {
      this.handleActionError(error);
    } finally {
      this.finishAction();
    }
  }

  async park(): Promise<void> {
    if (!this.state.activeSlotId || !this.state.game) {
      this.update({ gamesOpen: true });
      return;
    }

    if (!(await this.beginAction())) {
      return;
    }

    try {
      const slotId = this.state.activeSlotId;
      const game = this.state.game;
      const save = createSave(game);
      const saved = await this.api.saveGame(
        slotId,
        {
          expectedRevision: this.state.revision ?? 0,
          fencingToken: this.state.fencingToken ?? 0,
          clientInstanceId: this.state.clientInstanceId,
          snapshot: save,
        },
        newIdempotencyKey(),
      );

      this.upsertSlot(saved.slot);
      this.update({ revision: saved.slot.revision });
      await saveLocalConfirmed(slotId, saved.slot.revision, save, true);

      await this.api.leaseGame(slotId, {
        action: "release",
        clientInstanceId: this.state.clientInstanceId,
        fencingToken: this.state.fencingToken ?? 0,
      });

      this.activeEpoch += 1;
      this.stopHeartbeat();
      this.dirtyGame = null;
      this.failedSave = null;
      clearActiveSlotId();
      await clearLocalSyncCache();
      this.update({
        activeSlotId: null,
        activeLabel: null,
        revision: null,
        fencingToken: null,
        lease: null,
        game: null,
        status: "saved",
        pauseReason: null,
        error: null,
        gamesOpen: true,
        slots: this.state.slots.map((slot) => ({ ...slot, leased: false })),
      });
    } catch (error) {
      this.handleActionError(error);
    } finally {
      this.finishAction();
    }
  }

  async abandonCurrent(): Promise<void> {
    if (!this.state.activeSlotId || !this.state.game) {
      return;
    }

    if (!(await this.beginAction())) {
      return;
    }

    const keepGamesOpen = this.state.gamesOpen;

    try {
      const slotId = this.state.activeSlotId;
      await this.api.deleteGame(slotId, {
        expectedRevision: this.state.revision ?? 0,
        clientInstanceId: this.state.clientInstanceId,
        fencingToken: this.state.fencingToken ?? undefined,
      });

      this.activeEpoch += 1;
      this.stopHeartbeat();
      this.dirtyGame = null;
      this.failedSave = null;
      clearActiveSlotId();
      await clearLocalSyncCache();
      this.update({
        activeSlotId: null,
        activeLabel: null,
        revision: null,
        fencingToken: null,
        lease: null,
        game: null,
        status: "saved",
        pauseReason: null,
        error: null,
        gamesOpen: keepGamesOpen,
        slots: this.state.slots.filter((slot) => slot.id !== slotId),
      });
    } catch (error) {
      this.handleActionError(error);
    } finally {
      this.finishAction();
    }
  }

  async deleteSlot(slotId: string): Promise<void> {
    if (slotId === this.state.activeSlotId) {
      await this.abandonCurrent();
      return;
    }

    if (!(await this.beginAction())) {
      return;
    }

    try {
      const slot = this.state.slots.find((candidate) => candidate.id === slotId);

      if (!slot) {
        throw new Error("That game slot does not exist.");
      }

      const lease = this.state.lease;
      const withLease =
        lease?.slotId === slotId && lease.clientInstanceId === this.state.clientInstanceId;
      await this.api.deleteGame(slotId, {
        expectedRevision: slot.revision,
        clientInstanceId: this.state.clientInstanceId,
        ...(withLease ? { fencingToken: lease.fencingToken } : {}),
      });
      this.update({
        slots: this.state.slots.filter((candidate) => candidate.id !== slotId),
      });
    } catch (error) {
      this.handleActionError(error);
    } finally {
      this.finishAction();
    }
  }

  async useRecoveryCode(code: string): Promise<void> {
    if (this.state.busy || this.state.activeSlotId) {
      this.update({ error: "Park the current run before changing the recovery code." });
      return;
    }

    this.update({ busy: true, error: null });

    try {
      await this.api.createSession(code.trim());
      const list = await this.api.getGames();

      storePlayerKey(code.trim());
      clearActiveSlotId();
      await clearLocalSyncCache();
      this.activeEpoch += 1;
      this.dirtyGame = null;
      this.failedSave = null;
      this.stopHeartbeat();
      this.update({
        playerKey: code.trim(),
        slots: list.slots,
        lease: list.lease,
        limits: list.limits,
        game: null,
        activeSlotId: null,
        activeLabel: null,
        revision: null,
        fencingToken: null,
        tail: null,
        legacyImportAvailable: false,
        connected: true,
        status: "saved",
        gamesOpen: true,
        pauseReason: null,
        error: null,
        runSummary: null,
      });
    } catch (error) {
      this.update({
        error: errorMessage(error),
        status: this.state.connected ? this.state.status : "offline",
      });
    } finally {
      this.update({ busy: false });
    }
  }

  async importLegacySave(): Promise<void> {
    if (this.state.busy) {
      return;
    }

    const legacy = await loadLocalSave();

    if (!legacy) {
      this.update({ error: "No local save is available to import.", legacyImportAvailable: false });
      return;
    }

    if (!(await this.beginAction())) {
      return;
    }

    let playSlotId: string | null = null;

    try {
      const created = await this.api.createGame("Imported local run", legacy);
      await clearLocalGame();
      this.upsertSlot({ ...created.slot, leased: false });
      this.update({ legacyImportAvailable: false });

      if (!this.state.activeSlotId && !this.state.lease) {
        playSlotId = created.slot.id;
      } else {
        this.update({ gamesOpen: true });
      }
    } catch (error) {
      this.handleActionError(error);
    } finally {
      this.finishAction();
    }

    if (playSlotId) {
      await this.playSlot(playSlotId);
    }
  }

  async saveTailAsNewSlot(): Promise<void> {
    const tail = this.state.tail;

    if (!tail || this.state.busy) {
      return;
    }

    this.update({ busy: true, error: null });

    try {
      const created = await this.api.createGame("Recovered tail", tail.save);
      await clearLocalTail();
      this.upsertSlot({ ...created.slot, leased: false });
      this.update({ tail: null, gamesOpen: true });
    } catch (error) {
      this.update({ error: errorMessage(error) });
    } finally {
      this.update({ busy: false });
    }
  }

  async discardTail(): Promise<void> {
    await clearLocalTail();
    this.update({ tail: null });
  }
}
