import { useEffect, useRef, useState } from "react";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { CharacterPane } from "./components/CharacterPane";
import { MapPane } from "./components/MapPane";
import { Overmap } from "./components/Overmap";
import { PackPanel } from "./components/PackPanel";
import { TabbedSidebar } from "./components/TabbedSidebar";
import { Topbar } from "./components/Topbar";
import { dispatch } from "./engine/commands";
import type { Command } from "./engine/commands";
import { createGame } from "./engine/game";
import type { GameState } from "./engine/game";
import { clearLocalGame, loadLocalGame, saveLocalGame } from "./platform/localSave";
import { GameCanvas } from "./ui/GameCanvas";
import { applyKey, directionForKey } from "./ui/keyboard";
import { randomSeed } from "./ui/seed";
import "./styles.css";

type AppProps = {
  createSeed?: () => number;
};

const AUTOSAVE_DELAY_MS = 300;

export function App({ createSeed = randomSeed }: AppProps = {}) {
  const [game, setGame] = useState<GameState | null>(null);
  const [overmapOpen, setOvermapOpen] = useState(false);
  const userAction = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void loadLocalGame().then((saved) => {
      if (!cancelled && !userAction.current && saved) {
        setGame(saved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!game) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void saveLocalGame(game).catch(() => undefined);
    }, AUTOSAVE_DELAY_MS);

    return () => window.clearTimeout(timeout);
  }, [game]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && overmapOpen) {
        setOvermapOpen(false);
        return;
      }

      if (overmapOpen) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key.toLowerCase() === "g") {
        event.preventDefault();
        setGame((current) => (current ? dispatch(current, { type: "pickup" }) : current));
        return;
      }

      if (!directionForKey(event.key)) {
        return;
      }

      event.preventDefault();
      setGame((current) => applyKey(current, event.key));
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overmapOpen]);

  const runCommand = (command: Command) => {
    setGame((current) => (current ? dispatch(current, command) : current));
  };

  const startNewGame = () => {
    userAction.current = true;
    setOvermapOpen(false);
    void clearLocalGame();
    setGame(createGame(createSeed()));
  };

  const abandonGame = () => {
    userAction.current = true;
    setOvermapOpen(false);
    setGame(null);
    void clearLocalGame();
  };

  return (
    <div className="app-shell">
      <Topbar
        name={APP_NAME}
        version={APP_VERSION}
        game={game}
        onNewGame={startNewGame}
        onOpenOvermap={() => setOvermapOpen(true)}
        onAbandon={abandonGame}
      />
      <main className="workspace">
        <CharacterPane />
        <MapPane>
          <GameCanvas state={game} />
          {game ? null : (
            <div className="map-empty" data-testid="map-empty">
              <p className="map-empty-title">No run yet.</p>
              <p>
                Choose <strong>New game</strong>, then move with the arrow keys, WASD, vi keys, or
                the numpad.
              </p>
            </div>
          )}
        </MapPane>
        <TabbedSidebar
          packPanel={
            game ? (
              <PackPanel
                game={game}
                onPickup={() => runCommand({ type: "pickup" })}
                onDrop={(index) => runCommand({ type: "drop", index })}
                onEquip={(index) => runCommand({ type: "equip", index })}
                onUse={(index) => runCommand({ type: "use", index })}
                onUnequip={(slot) => runCommand({ type: "unequip", slot })}
              />
            ) : undefined
          }
        />
      </main>
      {overmapOpen && game ? <Overmap game={game} onClose={() => setOvermapOpen(false)} /> : null}
    </div>
  );
}
