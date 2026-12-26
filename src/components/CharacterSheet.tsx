import { ABILITY_IDS, ABILITY_INFO } from "../content/abilities";
import type { AbilityId } from "../content/abilities";
import { derivedStats, nextPracticeCost } from "../engine/abilities";
import { playerAttackBonus, playerDefense } from "../engine/combat";
import type { Command } from "../engine/commands";
import {
  carriedWeight,
  carryCapacity,
  isOverCapacity,
  movementAllowanceFor,
} from "../engine/encumbrance";
import type { GameState } from "../engine/game";

type CharacterSheetProps = {
  game: GameState;
  onCommand: (command: Command) => void;
};

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function CharacterSheet({ game, onCommand }: CharacterSheetProps) {
  const stats = derivedStats(game.character.abilities);
  const weight = carriedWeight(game);
  const capacity = carryCapacity(game);
  const over = isOverCapacity(game);
  const walk = movementAllowanceFor(game, "walk");
  const sprint = movementAllowanceFor(game, "sprint");
  const sneak = movementAllowanceFor(game, "sneak");

  return (
    <div className="character-sheet" data-testid="character-sheet">
      <h2>Character and skills</h2>
      <p className="sheet-note">
        Abilities have no upgrade cap. Practice builds as you take on harder challenges.
      </p>

      <section className="sheet-section" aria-labelledby="abilities-heading">
        <h3 id="abilities-heading">Abilities</h3>
        <ul className="ability-list">
          {ABILITY_IDS.map((ability: AbilityId) => {
            const progress = game.character.abilities[ability];
            const cost = nextPracticeCost(ability, progress.value);

            return (
              <li key={ability} className="ability-item" data-testid={`ability-${ability}`}>
                <div className="ability-heading">
                  <span className="ability-name">{ABILITY_INFO[ability].name}</span>
                  <span className="ability-value">{progress.value}</span>
                </div>
                <progress
                  className="ability-meter"
                  max={cost}
                  value={progress.practice}
                  aria-label={`${ABILITY_INFO[ability].name} practice`}
                />
                <div className="ability-progress">
                  {progress.practice} / {cost} practice
                </div>
                <p className="ability-hint">{ABILITY_INFO[ability].hint}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="sheet-section" aria-labelledby="derived-heading">
        <h3 id="derived-heading">Derived</h3>
        <dl className="derived-list">
          <div>
            <dt>Carrying</dt>
            <dd data-testid="derived-carrying">
              {weight.toFixed(1)} / {capacity.toFixed(1)}
              {over ? " (over capacity)" : ""}
            </dd>
          </div>
          <div>
            <dt>Move</dt>
            <dd data-testid="derived-movement">
              {walk} step{walk === 1 ? "" : "s"} · sprint {sprint}
              {game.sneaking ? ` · sneak ${sneak}` : ""}
              {game.sprintRecovery ? " · recovering" : ""}
            </dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd>{signed(playerAttackBonus(game))}</dd>
          </div>
          <div>
            <dt>Evasion</dt>
            <dd>{playerDefense(game)}</dd>
          </div>
          <div>
            <dt>Damage</dt>
            <dd>{signed(stats.damage)}</dd>
          </div>
          <div>
            <dt>Social</dt>
            <dd>{signed(stats.social)}</dd>
          </div>
          <div>
            <dt>Lore</dt>
            <dd>{signed(stats.lore)}</dd>
          </div>
          <div>
            <dt>Magic</dt>
            <dd>{signed(stats.magic)}</dd>
          </div>
          <div>
            <dt>Crit</dt>
            <dd>{signed(stats.crit)}</dd>
          </div>
          <div>
            <dt>Loot</dt>
            <dd>{signed(stats.loot)}</dd>
          </div>
        </dl>
      </section>

      <section className="sheet-section" aria-labelledby="sheet-actions-heading">
        <h3 id="sheet-actions-heading">Actions</h3>
        <div className="sheet-actions">
          <button
            type="button"
            className="pack-button pack-button--small"
            onClick={() => onCommand({ type: "interact" })}
          >
            Interact (E)
          </button>
          <button
            type="button"
            className="pack-button pack-button--small"
            aria-pressed={game.sneaking}
            onClick={() => onCommand({ type: "toggleSneak" })}
          >
            {game.sneaking ? "Sneak: on (Z)" : "Sneak: off (Z)"}
          </button>
        </div>
        <p className="ability-hint">
          Shift + move to sprint; the next move action catches your breath. Move into a fence,
          ledge, or rubble to climb or vault. Interact studies, reflects, lifts, forces, or climbs
          what is next to you.
        </p>
      </section>
    </div>
  );
}
