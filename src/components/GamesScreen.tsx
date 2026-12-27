import { useEffect, useState } from "react";
import type { GameLimits, LeaseInfo, SlotSummary } from "@rogueish/shared";
import { ADVANCEMENT } from "../content/advancement";
import { CALLINGS } from "../content/callings";
import type { PlayerDeletionState, RemoteSaveStatus } from "../platform/RemoteSaveController";
import { useDialogFocus } from "../ui/useDialogFocus";

type GamesScreenProps = {
  slots: SlotSummary[];
  lease: LeaseInfo | null;
  limits: GameLimits | null;
  activeSlotId: string | null;
  currentClientInstanceId: string;
  playerKey: string;
  status: RemoteSaveStatus;
  busy: boolean;
  error: string | null;
  legacyImportAvailable: boolean;
  playerDeletion: PlayerDeletionState | null;
  onClose: () => void;
  onNewGame: () => void;
  onPlay: (slotId: string, takeover?: boolean) => void;
  onPark: () => void;
  onDelete: (slotId: string) => void;
  onDeletePlayer: () => void;
  onContinueAfterDeletion: () => void;
  onResolvePlayerDeletion: () => void;
  onUseRecoveryCode: (code: string) => void;
  onImportLocalSave: () => void;
  onReconnect: () => void;
};

function dateLabel(value: string | null): string {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function GamesScreen({
  slots,
  lease,
  limits,
  activeSlotId,
  currentClientInstanceId,
  playerKey,
  status,
  busy,
  error,
  legacyImportAvailable,
  playerDeletion,
  onClose,
  onNewGame,
  onPlay,
  onPark,
  onDelete,
  onDeletePlayer,
  onContinueAfterDeletion,
  onResolvePlayerDeletion,
  onUseRecoveryCode,
  onImportLocalSave,
  onReconnect,
}: GamesScreenProps) {
  const [code, setCode] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    onEscape: playerDeletion || busy ? undefined : onClose,
  });
  const confirmDialogRef = useDialogFocus<HTMLDivElement>({
    active: confirmDeleteOpen && playerDeletion === null,
    initialFocusSelector: "[data-delete-cancel]",
    onEscape: busy ? undefined : () => setConfirmDeleteOpen(false),
  });

  useEffect(() => {
    if (playerDeletion) {
      setConfirmDeleteOpen(false);
    }
  }, [playerDeletion]);

  const copyRecoveryCode = async () => {
    try {
      await navigator.clipboard.writeText(playerKey);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <>
      <div
        ref={dialogRef}
        className="overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="games-title"
        aria-describedby={playerDeletion ? "player-deletion-description" : "games-description"}
        tabIndex={-1}
      >
        <div className="overlay-panel">
          <header className="overlay-header">
            <div>
              <p className="overlay-kicker">{playerDeletion ? "Danger zone" : "Server saves"}</p>
              <h2 id="games-title">Games</h2>
            </div>
            {playerDeletion ? null : (
              <button type="button" className="overlay-close" onClick={onClose} disabled={busy}>
                Close
              </button>
            )}
          </header>

          {playerDeletion ? (
            <section className="games-deleted" aria-labelledby="player-deletion-title">
              <h2 id="player-deletion-title">
                {playerDeletion.status === "deleted"
                  ? "All player data deleted"
                  : playerDeletion.status === "pending"
                    ? "Deletion in progress"
                    : "Deletion could not be confirmed"}
              </h2>
              <p id="player-deletion-description" className="overlay-copy" role="status">
                {playerDeletion.status === "deleted"
                  ? "Every server save for this player has been permanently deleted: all slots, the active run, leases, and sessions. Your old recovery code is invalid. Continue with a new identity to register a fresh recovery code."
                  : playerDeletion.status === "pending"
                    ? "Another tab started deleting all player data for this player. Play and writes are paused so nothing can overwrite the deletion. If this does not finish, reload this page to check the deletion status."
                    : "The deletion could not be fully confirmed or completed. Your stored recovery code is paused: it will not be registered again and local saves will not be imported until this is resolved. Check again when the save service is reachable."}
              </p>
              {error ? (
                <p className="games-error" role="alert">
                  {error}
                </p>
              ) : null}
              {playerDeletion.status === "unconfirmed" ? (
                <div className="games-toolbar-actions">
                  <button
                    type="button"
                    className="overlay-close"
                    onClick={onResolvePlayerDeletion}
                    disabled={busy}
                  >
                    {busy ? "Checking deletion status..." : "Check deletion status"}
                  </button>
                </div>
              ) : playerDeletion.status === "deleted" ? (
                <div className="games-toolbar-actions">
                  <button
                    type="button"
                    className="overlay-close"
                    onClick={onContinueAfterDeletion}
                    disabled={busy}
                  >
                    {busy ? "Creating a new identity..." : "Continue with a new identity"}
                  </button>
                </div>
              ) : null}
            </section>
          ) : (
            <>
              <p id="games-description" className="overlay-copy">
                Every run is saved to its own slot. Only one slot per player is being played at a
                time, and the current slot has to be parked or saved before another one can take its
                place.
              </p>

              <section className="games-recovery" aria-labelledby="recovery-title">
                <div>
                  <h3 id="recovery-title">Recovery code</h3>
                  <p>
                    Save this code somewhere safe. Entering it in another browser reaches these same
                    game slots.
                  </p>
                </div>
                <code className="games-recovery-code" data-testid="player-key">
                  {playerKey || "Connecting..."}
                </code>
                <div className="games-recovery-actions">
                  <button
                    type="button"
                    className="overlay-close games-secondary"
                    onClick={() => void copyRecoveryCode()}
                    disabled={!playerKey}
                    aria-label="Copy recovery code"
                  >
                    {copyState === "copied" ? "Copied" : "Copy code"}
                  </button>
                  {copyState === "failed" ? (
                    <span className="games-copy-failed" role="status">
                      Clipboard unavailable; select and copy the code.
                    </span>
                  ) : null}
                </div>
                <form
                  className="games-recovery-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    onUseRecoveryCode(code);
                  }}
                >
                  <label htmlFor="recovery-code-input">Use a recovery code</label>
                  <input
                    id="recovery-code-input"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="Paste a recovery code"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="submit"
                    className="overlay-close games-secondary"
                    disabled={busy || activeSlotId !== null || code.trim().length === 0}
                    title={
                      activeSlotId !== null
                        ? "Park the current run before changing the recovery code."
                        : undefined
                    }
                  >
                    Use code
                  </button>
                </form>
              </section>

              {error ? (
                <p className="games-error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="games-toolbar">
                <p className="games-limit">
                  {slots.length}
                  {limits ? ` / ${limits.maxSlots}` : ""} slots
                  {limits ? ` · ${Math.round(limits.leaseTtlMs / 1000)}s lease` : ""}
                </p>
                <div className="games-toolbar-actions">
                  {status === "offline" ? (
                    <button
                      type="button"
                      className="overlay-close games-secondary"
                      onClick={onReconnect}
                    >
                      Reconnect
                    </button>
                  ) : null}
                  {legacyImportAvailable ? (
                    <button
                      type="button"
                      className="overlay-close games-secondary"
                      onClick={onImportLocalSave}
                      disabled={busy}
                    >
                      Import local save
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="overlay-close"
                    onClick={onNewGame}
                    disabled={busy}
                  >
                    New game
                  </button>
                </div>
              </div>

              {slots.length === 0 ? (
                <p className="games-empty">
                  No saved runs yet. Start a new game or import a local save.
                </p>
              ) : (
                <ul className="games-list">
                  {slots.map((slot) => {
                    const active = slot.id === activeSlotId;
                    const leasedByOther =
                      lease?.slotId === slot.id &&
                      lease.clientInstanceId !== currentClientInstanceId;

                    const calling =
                      slot.calling && slot.calling in CALLINGS
                        ? CALLINGS[slot.calling as keyof typeof CALLINGS]
                        : null;
                    const rank =
                      slot.classRank !== undefined
                        ? ADVANCEMENT.classes.ranks[slot.classRank - 1]
                        : undefined;
                    const classParts = [
                      slot.characterName && slot.characterName !== slot.label
                        ? slot.characterName
                        : undefined,
                      calling?.name,
                      rank && slot.classStage !== undefined
                        ? `${rank} stage ${slot.classStage}`
                        : undefined,
                      slot.level !== undefined ? `Level ${slot.level}` : undefined,
                      slot.act !== undefined ? `Act ${slot.act}` : undefined,
                    ].filter((part): part is string => Boolean(part));

                    return (
                      <li
                        key={slot.id}
                        className={`games-card${active ? " games-card--active" : ""}`}
                        data-testid="game-slot"
                      >
                        <div className="games-card-main">
                          <div>
                            <h3>{slot.label}</h3>
                            {classParts.length > 0 ? (
                              <p className="site-kind game-class-line">{classParts.join(" · ")}</p>
                            ) : null}
                            <p className="site-kind">
                              {slot.area} · Turn {slot.turn} · Seed {slot.seed}
                            </p>
                          </div>
                          <span className="games-slot-state">
                            {active
                              ? "Active"
                              : leasedByOther
                                ? "Playing elsewhere"
                                : slot.leased
                                  ? "Leased"
                                  : "Idle"}
                          </span>
                        </div>
                        <p className="site-links">
                          Revision {slot.revision} · Last played {dateLabel(slot.lastPlayedAt)}
                        </p>
                        <div className="games-card-actions">
                          {leasedByOther ? (
                            <button
                              type="button"
                              className="overlay-close"
                              onClick={() => onPlay(slot.id, true)}
                              disabled={busy}
                            >
                              Take over {slot.label}
                            </button>
                          ) : active ? (
                            <button
                              type="button"
                              className="overlay-close games-secondary"
                              onClick={onPark}
                              disabled={busy}
                            >
                              Park {slot.label}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="overlay-close"
                              onClick={() => onPlay(slot.id)}
                              disabled={busy}
                            >
                              Play {slot.label}
                            </button>
                          )}
                          {!leasedByOther ? (
                            <button
                              type="button"
                              className="abandon-button"
                              onClick={() => onDelete(slot.id)}
                              disabled={busy}
                            >
                              Delete {slot.label}
                            </button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <section className="games-danger-zone" aria-labelledby="danger-zone-title">
                <div>
                  <h3 id="danger-zone-title">Danger zone</h3>
                  <p>
                    Delete every server save and session for this player. This is not the same as
                    deleting one slot: all slots, the active run, and the recovery code are removed.
                  </p>
                </div>
                <button
                  type="button"
                  className="abandon-button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={busy || status === "offline" || status === "connecting"}
                >
                  Delete all player data
                </button>
              </section>
            </>
          )}
        </div>
      </div>
      {confirmDeleteOpen && !playerDeletion ? (
        <div
          ref={confirmDialogRef}
          className="overlay overlay--confirm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-player-title"
          aria-describedby="delete-player-description"
          aria-busy={busy}
          tabIndex={-1}
        >
          <div className="overlay-panel">
            <header className="overlay-header">
              <div>
                <p className="overlay-kicker">Danger zone</p>
                <h2 id="delete-player-title">Delete all player data?</h2>
              </div>
            </header>
            <p id="delete-player-description" className="overlay-copy">
              This permanently deletes every server save for this player: all game slots, the active
              run, leases, and sessions. Your recovery code will stop working. This is not the same
              as deleting one slot, and it cannot be undone.
            </p>
            {error ? (
              <p className="games-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="games-confirm-actions">
              <button
                type="button"
                className="overlay-close games-secondary"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={busy}
                data-delete-cancel
              >
                Cancel
              </button>
              <button
                type="button"
                className="abandon-button"
                onClick={onDeletePlayer}
                disabled={busy}
              >
                {busy ? "Deleting all player data..." : "Delete all data permanently"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
