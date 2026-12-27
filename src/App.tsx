import { useCallback, useEffect, useRef, useState } from "react";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { AdminDialog } from "./components/AdminDialog";
import { CharacterPane } from "./components/CharacterPane";
import { CraftPanel } from "./components/CraftPanel";
import { CharacterSheet } from "./components/CharacterSheet";
import { CharacterStatus } from "./components/CharacterStatus";
import { ActionsPanel } from "./components/ActionsPanel";
import { DialogueOverlay } from "./components/DialogueOverlay";
import { DisplayDialog } from "./components/DisplayDialog";
import { JournalPanel } from "./components/JournalPanel";
import { MapLegend } from "./components/MapLegend";
import { GamesScreen } from "./components/GamesScreen";
import { HelpDialog } from "./components/HelpDialog";
import { LogPanel } from "./components/LogPanel";
import { MapPane } from "./components/MapPane";
import { NewGameWizard } from "./components/NewGameWizard";
import { Overmap } from "./components/Overmap";
import { PackPanel } from "./components/PackPanel";
import { RunEndSummary } from "./components/RunEndSummary";
import { SavePaused } from "./components/SavePaused";
import { SiteMessage } from "./components/SiteMessage";
import { SkillTreeOverlay } from "./components/SkillTreeOverlay";
import { TabbedSidebar } from "./components/TabbedSidebar";
import type { SidebarPanelId } from "./components/TabbedSidebar";
import { TailRecovery } from "./components/TailRecovery";
import { VendorOverlay } from "./components/VendorOverlay";
import { Topbar } from "./components/Topbar";
import { dispatch } from "./engine/commands";
import type { Command } from "./engine/commands";
import { createGame } from "./engine/game";
import type { CharacterCreationInput } from "./engine/creation";
import type { SkillId } from "./content/skills";
import { createRunSummary } from "./engine/runSummary";
import type { RunSummary } from "./engine/runSummary";
import type { View } from "./engine/display";
import type { GameState } from "./engine/game";
import type { RemoteApi } from "./platform/api";
import { clearLocalGame, loadLocalGame, saveLocalGame } from "./platform/localSave";
import { useRemoteSave } from "./platform/useRemoteSave";
import { useDisplayPreferences } from "./ui/useDisplayPreferences";
import { GameCanvas } from "./ui/GameCanvas";
import {
  ACTIONS,
  bindingLabelForAction,
  keyLabelsForAction,
  movementVectorForAction,
  resolveKey,
  type ActionId,
  type Direction,
} from "./ui/keymap";
import { KeymapContext, useKeymapState } from "./ui/keymapContext";
import { lookToward, toggleLookMode } from "./ui/look";
import type { LookMode } from "./ui/look";
import { randomSeed } from "./ui/seed";
import "./styles.css";

type AppProps = {
  createSeed?: () => number;
  sync?: boolean;
  api?: RemoteApi;
};

const AUTOSAVE_DELAY_MS = 300;

function commandForKeyAction(action: ActionId, direction?: Direction): Command | null {
  const vector = action === "sprint" ? direction : movementVectorForAction(action);

  if (action === "sprint") {
    return vector ? { type: "sprint", dx: vector[0], dy: vector[1] } : null;
  }

  if (vector) {
    return { type: "move", dx: vector[0], dy: vector[1] };
  }

  switch (action) {
    case "wait":
      return { type: "wait" };
    case "pickup":
      return { type: "pickup" };
    case "eat":
      return { type: "quickEat" };
    case "look":
      return { type: "look" };
    case "interact":
      return { type: "interact" };
    case "throw":
      return { type: "throwNearest" };
    case "fire":
      return { type: "fire" };
    case "rest":
      return { type: "rest" };
    case "sneak":
      return { type: "toggleSneak" };
    default:
      return null;
  }
}

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function App({ createSeed = randomSeed, sync = true, api }: AppProps = {}) {
  const remote = useRemoteSave(sync, createSeed, api);
  const display = useDisplayPreferences();
  const keymapState = useKeymapState();
  const { keymap } = keymapState;
  const [localGame, setLocalGame] = useState<GameState | null>(null);
  const [localRunSummary, setLocalRunSummary] = useState<RunSummary | null>(null);
  const [overmapOpen, setOvermapOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [skillTreeSkill, setSkillTreeSkill] = useState<SkillId | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<SidebarPanelId>("character");
  const [lookMode, setLookMode] = useState<LookMode>(null);
  const [mapView, setMapView] = useState<View | null>(null);
  const actionsToggleRef = useRef<HTMLButtonElement>(null);
  const userAction = useRef(false);

  const remoteState = remote.state;
  const controller = remote.controller;
  const game = sync ? remoteState.game : localGame;
  const remotePaused = sync && remoteState.status === "paused";
  const remoteBlocked =
    sync &&
    (remoteState.gamesOpen ||
      remoteState.playerDeletion !== null ||
      remoteState.tail !== null ||
      remoteState.runSummary !== null ||
      remoteState.status === "paused" ||
      remoteState.busy ||
      remoteState.status === "connecting" ||
      remoteState.status === "offline");
  const runSummary = sync ? remoteState.runSummary : localRunSummary;
  const dialogueOpen = Boolean(game?.dialogue);
  const vendorOpen = Boolean(game?.vendorOpen);
  const modalOpen =
    overmapOpen ||
    wizardOpen ||
    skillTreeSkill !== null ||
    dialogueOpen ||
    vendorOpen ||
    helpOpen ||
    adminOpen ||
    displayOpen ||
    runSummary !== null ||
    remotePaused ||
    (sync &&
      (remoteState.gamesOpen || remoteState.playerDeletion !== null || remoteState.tail !== null));
  const blocked =
    (sync ? remoteBlocked : localRunSummary !== null) ||
    wizardOpen ||
    skillTreeSkill !== null ||
    dialogueOpen ||
    vendorOpen ||
    helpOpen ||
    adminOpen ||
    displayOpen;
  const runCommand = useCallback(
    (command: Command) => {
      if (command.type === "look") {
        setLookMode((current) => toggleLookMode(current));
        return;
      }

      setLookMode(null);

      if (sync) {
        controller.applyGame((current) => dispatch(current, command));
      } else {
        setLocalGame((current) => (current ? dispatch(current, command) : current));
      }
    },
    [controller, sync],
  );
  const openHelp = useCallback(() => {
    setLegendOpen(false);
    setActionsOpen(false);
    setLookMode(null);
    setHelpOpen(true);
  }, []);
  const openAdmin = useCallback(() => {
    setLegendOpen(false);
    setActionsOpen(false);
    setLookMode(null);
    setAdminOpen(true);
  }, []);
  const openDisplay = useCallback(() => {
    setLegendOpen(false);
    setActionsOpen(false);
    setLookMode(null);
    setDisplayOpen(true);
  }, []);
  const openSkillTree = useCallback((skillId: SkillId) => {
    setLookMode(null);
    setSkillTreeSkill(skillId);
  }, []);
  const openPanel = useCallback((panel: SidebarPanelId) => {
    setLookMode(null);
    setActivePanel(panel);
  }, []);
  const runKeyAction = useCallback(
    (action: ActionId, direction?: Direction) => {
      const panel = ACTIONS[action].panel;

      if (panel) {
        openPanel(panel);
        return;
      }

      if (action === "help") {
        openHelp();
        return;
      }

      const command = commandForKeyAction(action, direction);

      if (command) {
        runCommand(command);
      }
    },
    [openHelp, openPanel, runCommand],
  );

  useEffect(() => {
    if (sync) {
      return;
    }

    let cancelled = false;

    void loadLocalGame().then((saved) => {
      if (!cancelled && !userAction.current && saved) {
        setLocalGame(saved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [sync]);

  useEffect(() => {
    if (sync || !localGame || localGame.character.hp <= 0) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void saveLocalGame(localGame).catch(() => undefined);
    }, AUTOSAVE_DELAY_MS);

    return () => window.clearTimeout(timeout);
  }, [localGame, sync]);

  useEffect(() => {
    if (sync || !localGame || (localGame.character.hp > 0 && localGame.ending === null)) {
      return;
    }

    setLocalRunSummary(createRunSummary(localGame, "Local run"));
    setLocalGame(null);
    void clearLocalGame();
  }, [localGame, sync]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === "Escape") {
        if (lookMode !== null) {
          setLookMode(null);
          return;
        }

        // Dialogs own their Escape handling through useDialogFocus. These are the non-modal
        // panels that still use the app-level shortcut.
        if (legendOpen) {
          setLegendOpen(false);
          return;
        }

        if (actionsOpen) {
          actionsToggleRef.current?.focus();
          setActionsOpen(false);
          return;
        }

        return;
      }

      const resolved = resolveKey(event.key, { shift: event.shiftKey, keymap });
      const textEntry = isTextEntryTarget(event.target);

      if (resolved?.action === "help") {
        if (event.defaultPrevented || event.isComposing || modalOpen || textEntry) {
          return;
        }

        event.preventDefault();
        openHelp();
        return;
      }

      if (overmapOpen) {
        return;
      }

      if (blocked) {
        return;
      }

      if (event.defaultPrevented || event.isComposing || textEntry || !resolved) {
        return;
      }

      if (lookMode !== null && resolved.direction) {
        event.preventDefault();
        setLookMode(lookToward(lookMode, resolved.direction[0], resolved.direction[1]));
        return;
      }

      event.preventDefault();
      runKeyAction(resolved.action, resolved.direction);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    actionsOpen,
    blocked,
    keymap,
    legendOpen,
    lookMode,
    modalOpen,
    openHelp,
    overmapOpen,
    runKeyAction,
  ]);

  useEffect(() => {
    if (!game) {
      setLegendOpen(false);
      setActionsOpen(false);
      setLookMode(null);
    }
  }, [game]);

  const openNewGame = () => {
    setLegendOpen(false);
    setActionsOpen(false);
    setLookMode(null);
    setOvermapOpen(false);
    setSkillTreeSkill(null);
    setWizardOpen(true);
  };

  const createFromWizard = (creation: CharacterCreationInput, seed?: number) => {
    setWizardOpen(false);

    if (sync) {
      void controller.createNewGame(creation, seed);
      return;
    }

    userAction.current = true;
    setOvermapOpen(false);
    setLocalRunSummary(null);
    void clearLocalGame();
    setLocalGame(createGame(seed ?? createSeed(), creation));
  };

  const abandonGame = () => {
    setLookMode(null);

    if (sync) {
      void controller.abandonCurrent();
      return;
    }

    userAction.current = true;
    setOvermapOpen(false);
    setLocalGame(null);
    void clearLocalGame();
  };

  const syncStatus = !sync
    ? null
    : remoteState.status === "paused"
      ? "Paused"
      : remoteState.status === "offline"
        ? "Offline"
        : remoteState.status === "connecting"
          ? "Connecting"
          : remoteState.status === "saving"
            ? "Saving"
            : "Saved";

  const helpHint = bindingLabelForAction("help", keymap);
  const moveHint = (["moveUp", "moveDown", "moveLeft", "moveRight"] as const)
    .map((action) => keyLabelsForAction(action, keymap).join("/") || "unbound")
    .join(" ");
  const diagonalHint = (["moveUpLeft", "moveUpRight", "moveDownLeft", "moveDownRight"] as const)
    .map((action) => keyLabelsForAction(action, keymap).join("/") || "unbound")
    .join(" ");

  return (
    <KeymapContext.Provider value={keymapState}>
      <div className="app-shell">
        <Topbar
          name={APP_NAME}
          version={APP_VERSION}
          game={game}
          onNewGame={openNewGame}
          onOpenHelp={openHelp}
          onOpenAdmin={openAdmin}
          onOpenDisplay={openDisplay}
          onOpenOvermap={() => {
            setLegendOpen(false);
            setActionsOpen(false);
            setLookMode(null);
            setOvermapOpen(true);
          }}
          onAbandon={abandonGame}
          onOpenGames={
            sync
              ? () => {
                  setLegendOpen(false);
                  setActionsOpen(false);
                  setOvermapOpen(false);
                  setLookMode(null);
                  controller.openGames();
                }
              : undefined
          }
          onSaveNow={
            sync
              ? () => {
                  setLookMode(null);
                  void controller.saveNow();
                }
              : undefined
          }
          syncStatus={syncStatus}
          paused={remotePaused}
          busy={sync && (remoteState.busy || remoteState.status === "connecting")}
          newGameDisabled={
            sync &&
            (!remoteState.connected ||
              remoteState.busy ||
              remoteState.status === "paused" ||
              remoteState.status === "connecting" ||
              remoteState.status === "offline")
          }
        />
        {remotePaused && game ? (
          <SavePaused
            reason={remoteState.pauseReason ?? "The save service is unavailable."}
            busy={remoteState.busy}
            onRetry={() => void controller.resume()}
            onOpenGames={() => {
              setLegendOpen(false);
              setActionsOpen(false);
              setLookMode(null);
              controller.openGames();
            }}
          />
        ) : null}
        <main className="workspace">
          <CharacterPane game={game} onCommand={runCommand} onOpenSkillTree={openSkillTree} />
          <MapPane footer={game ? <SiteMessage game={game} lookMode={lookMode} /> : undefined}>
            <GameCanvas
              state={game}
              reducedMotion={display.reducedMotion}
              onViewChange={setMapView}
            />
            {game ? (
              <MapLegend
                game={game}
                view={mapView}
                open={legendOpen}
                onToggle={() => {
                  if (!legendOpen) {
                    setLookMode(null);
                  }
                  setLegendOpen((value) => !value);
                  setActionsOpen(false);
                }}
              />
            ) : null}
            {game ? (
              <ActionsPanel
                game={game}
                open={actionsOpen}
                onToggle={() => {
                  if (!actionsOpen) {
                    setLookMode(null);
                  }
                  setActionsOpen((value) => !value);
                  setLegendOpen(false);
                }}
                onAction={runCommand}
                toggleRef={actionsToggleRef}
              />
            ) : null}
            {game ? null : (
              <div className="map-empty" data-testid="map-empty">
                <p className="map-empty-title">No run yet.</p>
                {sync ? (
                  <p>
                    {remoteState.status === "connecting"
                      ? "Connecting to the save service..."
                      : remoteState.status === "offline"
                        ? "The save service is unreachable. Open Games to reconnect."
                        : remoteState.gamesOpen
                          ? "Choose a saved run or start a new game."
                          : "Choose New game to create a server-backed slot, or open Games to pick one."}
                  </p>
                ) : (
                  <p>
                    Choose <strong>New game</strong>, then move with {moveHint} or diagonals{" "}
                    {diagonalHint}.{" "}
                    {helpHint
                      ? `Press ${helpHint} for all controls.`
                      : "Open Help for all controls."}
                  </p>
                )}
              </div>
            )}
          </MapPane>
          <TabbedSidebar
            activePanel={activePanel}
            onPanelChange={openPanel}
            characterPanel={
              game ? (
                <CharacterSheet
                  game={game}
                  onCommand={runCommand}
                  onOpenSkillTree={openSkillTree}
                />
              ) : undefined
            }
            statusPanel={
              game ? (
                <CharacterStatus game={game} onRest={() => runCommand({ type: "rest" })} />
              ) : undefined
            }
            journalPanel={
              game ? (
                <JournalPanel
                  game={game}
                  onTrack={(questId) => runCommand({ type: "trackQuest", questId })}
                />
              ) : undefined
            }
            logPanel={game ? <LogPanel game={game} /> : undefined}
            craftPanel={
              game ? (
                <CraftPanel
                  game={game}
                  onCraft={(recipeId) => runCommand({ type: "craft", recipeId })}
                />
              ) : undefined
            }
            packPanel={
              game ? (
                <PackPanel
                  game={game}
                  onPickup={() => runCommand({ type: "pickup" })}
                  onDrop={(index) => runCommand({ type: "drop", index })}
                  onEquip={(index) => runCommand({ type: "equip", index })}
                  onUse={(index) => runCommand({ type: "use", index })}
                  onThrow={(index) => runCommand({ type: "throw", index })}
                  onUnequip={(slot) => runCommand({ type: "unequip", slot })}
                />
              ) : undefined
            }
          />
        </main>
        {helpOpen ? <HelpDialog onClose={() => setHelpOpen(false)} /> : null}
        {adminOpen ? <AdminDialog onClose={() => setAdminOpen(false)} /> : null}
        {displayOpen ? (
          <DisplayDialog
            preferences={display.preferences}
            reducedMotion={display.reducedMotion}
            systemPrefersReducedMotion={display.systemPrefersReducedMotion}
            onChangeTextSize={display.setTextSize}
            onChangeMotion={display.setMotion}
            onClose={() => setDisplayOpen(false)}
          />
        ) : null}
        {overmapOpen && game && !remoteState.gamesOpen && remoteState.tail === null ? (
          <Overmap game={game} onClose={() => setOvermapOpen(false)} />
        ) : null}
        {sync && remoteState.gamesOpen && remoteState.tail === null ? (
          <GamesScreen
            slots={remoteState.slots}
            lease={remoteState.lease}
            limits={remoteState.limits}
            activeSlotId={remoteState.activeSlotId}
            currentClientInstanceId={remoteState.clientInstanceId}
            playerKey={remoteState.playerKey}
            status={remoteState.status}
            busy={remoteState.busy}
            error={remoteState.error}
            legacyImportAvailable={remoteState.legacyImportAvailable}
            playerDeletion={remoteState.playerDeletion}
            onClose={() => controller.closeGames()}
            onNewGame={openNewGame}
            onPlay={(slotId, takeover) => void controller.playSlot(slotId, takeover)}
            onPark={() => void controller.park()}
            onDelete={(slotId) => void controller.deleteSlot(slotId)}
            onDeletePlayer={() => void controller.deletePlayer()}
            onContinueAfterDeletion={() => void controller.continueWithFreshIdentity()}
            onResolvePlayerDeletion={() => void controller.resolvePlayerDeletion()}
            onUseRecoveryCode={(code) => void controller.useRecoveryCode(code)}
            onImportLocalSave={() => void controller.importLegacySave()}
            onReconnect={() => controller.reconnect()}
          />
        ) : null}
        {runSummary ? (
          <RunEndSummary
            summary={runSummary}
            error={sync ? remoteState.error : null}
            onClose={() => {
              if (sync) {
                controller.dismissRunSummary();
              } else {
                setLocalRunSummary(null);
              }
            }}
          />
        ) : null}
        {sync && remoteState.tail ? (
          <TailRecovery
            tail={remoteState.tail}
            busy={remoteState.busy}
            error={remoteState.error}
            onSaveAsNewSlot={() => void controller.saveTailAsNewSlot()}
            onDiscard={() => void controller.discardTail()}
          />
        ) : null}
        {skillTreeSkill && game && !wizardOpen ? (
          <SkillTreeOverlay
            game={game}
            skillId={skillTreeSkill}
            onCommand={runCommand}
            onClose={() => setSkillTreeSkill(null)}
          />
        ) : null}
        {game?.dialogue && !wizardOpen ? (
          <DialogueOverlay
            game={game}
            onCommand={runCommand}
            onClose={() => runCommand({ type: "closeDialogue" })}
          />
        ) : null}
        {game?.vendorOpen && !wizardOpen ? (
          <VendorOverlay
            game={game}
            vendorId={game.vendorOpen}
            onCommand={runCommand}
            onClose={() => runCommand({ type: "closeVendor" })}
          />
        ) : null}
        {wizardOpen ? (
          <NewGameWizard onCreate={createFromWizard} onCancel={() => setWizardOpen(false)} />
        ) : null}
      </div>
    </KeymapContext.Provider>
  );
}
