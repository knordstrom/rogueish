import type { GameState } from "../engine/game";
import type { AreaKind } from "../engine/tiles";
import type { SpecialSite } from "../engine/cave";
import { useDialogFocus } from "../ui/useDialogFocus";

type OvermapProps = {
  game: GameState;
  onClose: () => void;
};

const KIND_LABELS: Record<AreaKind, string> = {
  town: "Town",
  interior: "Interior",
  cave: "Cave",
};

const SITE_LABELS: Record<SpecialSite, string> = {
  settlement: "Settlement",
  shrine: "Shrine",
  lake: "Lake",
  nest: "Nest",
  resonator: "Resonator",
};

export function Overmap({ game, onClose }: OvermapProps) {
  const sites = game.visited.map((id) => ({ id, area: game.areas[id]! }));
  const dialogRef = useDialogFocus<HTMLDivElement>({ onEscape: onClose });

  return (
    <div
      ref={dialogRef}
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="overmap-title"
      aria-describedby="overmap-description"
      tabIndex={-1}
    >
      <div className="overlay-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Discovered sites</p>
            <h2 id="overmap-title">Overmap</h2>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>
        <p id="overmap-description" className="overlay-copy">
          The places you have found so far and the connections you have walked between them.
        </p>
        <ul className="site-list">
          {sites.map(({ id, area }) => {
            const level = game.cavePlan.levels[id];
            const description = level
              ? `Cave · depth ${level.depth} · ${level.band}${
                  level.site ? ` · ${SITE_LABELS[level.site]}` : ""
                }`
              : KIND_LABELS[area.map.kind];
            const connections = new Set<string>();

            for (const transition of Object.values(area.map.transitions)) {
              if (game.visited.includes(transition.to)) {
                connections.add(game.areas[transition.to]!.map.name);
              }
            }

            return (
              <li
                key={id}
                className={`site-card${id === game.currentArea ? " site-card--current" : ""}`}
              >
                <h3>{area.map.name}</h3>
                <p className="site-kind">
                  {description}
                  {id === game.currentArea ? " · Current location" : ""}
                </p>
                <p className="site-links">
                  {connections.size > 0
                    ? `Connections: ${Array.from(connections).join(", ")}`
                    : "No discovered connections"}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
