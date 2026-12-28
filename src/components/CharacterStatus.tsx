import { ADVANCEMENT, nextLevelThreshold } from "../content/advancement";
import { clockDisplay } from "../engine/character";
import { restBlockReason, restSpotNear } from "../engine/game";
import { HUNGER_STAGE_LABELS, hungerStageFor } from "../engine/hunger";
import type { GameState } from "../engine/game";
import { bindingLabelForAction } from "../ui/keymap";
import { useKeymap } from "../ui/keymapContext";

type CharacterStatusProps = {
  game: GameState;
  onRest: () => void;
};

const REST_REASONS = {
  dead: "The run is over.",
  "not-resting": "Find a bed or campfire to rest.",
  hostile: "Hostiles are too close to rest.",
  rested: "Take a meaningful action before resting again.",
} as const;

export function CharacterStatus({ game, onRest }: CharacterStatusProps) {
  const { keymap } = useKeymap();
  const { character, clock } = game;
  const calendar = clockDisplay(clock);
  const nextThreshold = nextLevelThreshold(character.level);
  const blocker = restBlockReason(game);
  const spot = restSpotNear(game);
  const hunger = hungerStageFor(game);
  const restKey = bindingLabelForAction("rest", keymap);
  const restLabel = restKey ? `Rest (${restKey})` : "Rest";
  const restHint =
    blocker === null
      ? `Rest at the ${spot ?? "bed"} or campfire${restKey ? ` (${restKey})` : ""}.`
      : REST_REASONS[blocker];

  return (
    <section
      className="character-status"
      aria-label="Character status"
      data-testid="character-status"
    >
      <div className="status-row">
        <span className="status-label">HP</span>
        <progress
          className="hp-meter"
          max={character.maxHp}
          value={character.hp}
          aria-label="Hit points"
          data-testid="hp-meter"
        />
        <span className="status-value" data-testid="hp-label">
          {character.hp} / {character.maxHp}
        </span>
      </div>
      <div className="status-row status-row--compact">
        <span className="status-value" data-testid="level-label">
          Level {character.level}
        </span>
        <span className="status-value" data-testid="xp-label">
          {nextThreshold === null ? `${character.xp} XP` : `${character.xp} / ${nextThreshold} XP`}
        </span>
        <span className="status-value" data-testid="insight-label">
          Insight {character.insight}
        </span>
      </div>
      <div className="status-row status-row--compact">
        <span className="status-value" data-testid="hunger-label">
          Hunger: {HUNGER_STAGE_LABELS[hunger]}
        </span>
        <span className="status-value" data-testid="satiety-label">
          {Math.round(game.satiety)}/{ADVANCEMENT.hunger.maxSatiety}
        </span>
      </div>
      <div className="status-row status-row--compact">
        <span className="status-value" data-testid="day-label">
          Day {calendar.day}
        </span>
        <span className="status-value" data-testid="clock-label">
          {calendar.timeLabel}
        </span>
        <span className="status-value" data-testid="date-label">
          {calendar.dateLabel}
        </span>
        <span
          className="status-value"
          data-testid="day-phase"
          role="img"
          aria-label={calendar.phaseLabel}
          title={calendar.phaseLabel}
        >
          {calendar.symbol}
        </span>
      </div>
      <div className="status-row status-row--compact">
        <span className="status-value">Kills {character.kills}</span>
        <span className="status-value" data-testid="coins-label">
          Coins {game.coins}
        </span>
        <button
          type="button"
          className="rest-button"
          onClick={onRest}
          disabled={blocker !== null}
          aria-label={restLabel}
        >
          {restLabel}
        </button>
      </div>
      {game.sneaking || game.sprintRecovery || game.wellFedTurns > 0 || game.resistanceTurns > 0 ? (
        <div className="status-effects" data-testid="status-effects">
          {game.sneaking ? <span>Sneaking</span> : null}
          {game.sprintRecovery ? <span>Recovering</span> : null}
          {game.wellFedTurns > 0 ? <span>Well fed</span> : null}
          {game.resistanceTurns > 0 ? <span>Warded</span> : null}
        </div>
      ) : null}
      <p className="rest-hint" data-testid="rest-hint">
        {restHint}
      </p>
    </section>
  );
}
