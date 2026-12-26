import { useEffect, useState } from "react";
import { APP_NAME, APP_VERSION } from "@rogueish/shared";
import { CharacterPane } from "./components/CharacterPane";
import { MapPane } from "./components/MapPane";
import { Overmap } from "./components/Overmap";
import { TabbedSidebar } from "./components/TabbedSidebar";
import { Topbar } from "./components/Topbar";
import { createGame } from "./engine/game";
import type { GameState } from "./engine/game";
import { GameCanvas } from "./ui/GameCanvas";
import { applyKey, directionForKey } from "./ui/keyboard";
import { randomSeed } from "./ui/seed";
import "./styles.css";

type AppProps = {
  createSeed?: () => number;
};

export function App({ createSeed = randomSeed }: AppProps = {}) {
  const [game, setGame] = useState<GameState | null>(null);
  const [overmapOpen, setOvermapOpen] = useState(false);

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

      if (!directionForKey(event.key)) {
        return;
      }

      event.preventDefault();
      setGame((current) => applyKey(current, event.key));
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overmapOpen]);

  const startNewGame = () => {
    setOvermapOpen(false);
    setGame(createGame(createSeed()));
  };

  return (
    <div className="app-shell">
      <Topbar
        name={APP_NAME}
        version={APP_VERSION}
        game={game}
        onNewGame={startNewGame}
        onOpenOvermap={() => setOvermapOpen(true)}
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
        <TabbedSidebar />
      </main>
      {overmapOpen && game ? <Overmap game={game} onClose={() => setOvermapOpen(false)} /> : null}
    </div>
  );
}
