import { useMemo } from "react";
import type { View } from "../engine/display";
import type { GameState } from "../engine/game";
import { buildScreenLegend } from "../engine/legend";
import type { LegendEntry } from "../engine/legend";

type MapLegendProps = {
  game: GameState;
  view: View | null;
  open: boolean;
  onToggle: () => void;
};

function LegendRow({ entry }: { entry: LegendEntry }) {
  return (
    <li className="legend-entry">
      <span className="legend-glyph" style={{ color: entry.color }} aria-hidden="true">
        {entry.glyph}
      </span>
      <span className="legend-label">{entry.label}</span>
      {entry.count > 1 ? <span className="legend-count">×{entry.count}</span> : null}
    </li>
  );
}

export function MapLegend({ game, view, open, onToggle }: MapLegendProps) {
  const entries = useMemo(
    () => (open && view ? buildScreenLegend(game, view) : []),
    [game, open, view],
  );

  return (
    <div className="map-legend">
      <button
        type="button"
        className="map-legend-toggle"
        aria-expanded={open}
        aria-controls="map-legend-panel"
        data-testid="legend-toggle"
        onClick={onToggle}
      >
        Legend
      </button>
      <section
        id="map-legend-panel"
        className="map-legend-panel"
        role="region"
        aria-label="Characters on screen"
        data-testid="legend-panel"
        tabIndex={0}
        hidden={!open}
      >
        <h2>Characters on screen</h2>
        <ul className="legend-list">
          {entries.map((entry) => (
            <LegendRow key={entry.key} entry={entry} />
          ))}
        </ul>
      </section>
    </div>
  );
}
