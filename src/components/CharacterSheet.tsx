import { ABILITY_IDS, ABILITY_INFO } from "../content/abilities";
import type { AbilityId } from "../content/abilities";
import { ADVANCEMENT } from "../content/advancement";
import { CALLINGS } from "../content/callings";
import { SKILL_IDS, SKILLS } from "../content/skills";
import type { SkillId } from "../content/skills";
import { derivedStats, nextPracticeCost } from "../engine/abilities";
import { classRankName, effectiveSkillCheckBonus, nextStageCost } from "../engine/classes";
import { playerAttackBonus, playerDefense } from "../engine/combat";
import { nextSkillLevelCost, regularPickTiers } from "../engine/skills";
import type { Command } from "../engine/commands";
import {
  carriedWeight,
  carryCapacity,
  isOverCapacity,
  movementAllowanceFor,
} from "../engine/encumbrance";
import type { GameState } from "../engine/game";
import { bindingLabelForAction } from "../ui/keymap";
import { useKeymap } from "../ui/keymapContext";

type CharacterSheetProps = {
  game: GameState;
  onCommand: (command: Command) => void;
  onOpenSkillTree?: (skillId: SkillId) => void;
};

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function CharacterSheet({ game, onCommand, onOpenSkillTree }: CharacterSheetProps) {
  const { keymap } = useKeymap();
  const stats = derivedStats(game.character.abilities);
  const weight = carriedWeight(game);
  const capacity = carryCapacity(game);
  const over = isOverCapacity(game);
  const walk = movementAllowanceFor(game, "walk");
  const sprint = movementAllowanceFor(game, "sprint");
  const sneak = movementAllowanceFor(game, "sneak");
  const calling = CALLINGS[game.character.calling];
  const nextClassCost = nextStageCost(game.character);
  const interactKey = bindingLabelForAction("interact", keymap);
  const sneakKey = bindingLabelForAction("sneak", keymap);
  const interactLabel = interactKey ? `Interact (${interactKey})` : "Interact";
  const sneakLabel = `${game.sneaking ? "Sneak: on" : "Sneak: off"}${
    sneakKey ? ` (${sneakKey})` : ""
  }`;

  return (
    <div className="character-sheet" data-testid="character-sheet">
      <h2>Character and skills</h2>
      <p className="sheet-note">
        {game.character.name} · {calling.name}. Abilities have no upgrade cap. Practice builds as
        you take on harder challenges.
      </p>

      <section className="sheet-section" aria-labelledby="class-heading">
        <h3 id="class-heading">Class</h3>
        <div className="class-summary" data-testid="class-summary">
          <div className="class-heading">
            <strong>{calling.name}</strong>
            <span>
              {classRankName(game.character)} stage {game.character.classStage}
            </span>
          </div>
          {nextClassCost === null ? (
            <p className="class-progress">Grandmaster stage 5</p>
          ) : (
            <>
              <progress
                className="ability-meter"
                max={nextClassCost}
                value={game.character.classXp}
                aria-label="Class experience"
              />
              <p className="class-progress">
                {game.character.classXp} / {nextClassCost} class XP to next stage
              </p>
            </>
          )}
          <p className="ability-hint">
            Class XP comes from favored abilities, favored skills, and signature actions. General
            level XP never advances a class stage.
          </p>
          <p className="ability-hint">Insight: {game.character.insight}</p>
          {game.character.specialization ? (
            <p className="class-specialization">
              Specialization:{" "}
              {calling.specializations.find((entry) => entry.id === game.character.specialization)
                ?.name ?? game.character.specialization}
            </p>
          ) : game.character.classRank >= ADVANCEMENT.classes.specializationRankIndex + 1 ? (
            <div className="specialization-choice">
              <p className="ability-hint">Choose your Adept specialization:</p>
              <div className="sheet-actions">
                {calling.specializations.map((specialization) => (
                  <button
                    key={specialization.id}
                    type="button"
                    className="pack-button pack-button--small"
                    aria-label={`Choose specialization ${specialization.name}`}
                    onClick={() =>
                      onCommand({
                        type: "chooseSpecialization",
                        specializationId: specialization.id,
                      })
                    }
                  >
                    {specialization.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="ability-hint">Specialization is chosen at Adept stage 1.</p>
          )}
        </div>
      </section>

      <section className="sheet-section" aria-labelledby="skills-heading">
        <h3 id="skills-heading">Skills</h3>
        <ul className="skill-list">
          {SKILL_IDS.map((skillId) => {
            const skill = game.character.skills[skillId];
            const cost = nextSkillLevelCost(skill);
            const pending = regularPickTiers(skill).length;

            return (
              <li key={skillId} className="skill-item" data-testid={`skill-${skillId}`}>
                <div className="skill-heading">
                  <span className="skill-name">{SKILLS[skillId].name}</span>
                  <span className="skill-value">
                    L{skill.level} · +{effectiveSkillCheckBonus(game.character, skillId)}
                  </span>
                </div>
                {cost === null ? (
                  <p className="ability-progress">Max level</p>
                ) : (
                  <>
                    <progress
                      className="ability-meter"
                      max={cost}
                      value={skill.practice}
                      aria-label={`${SKILLS[skillId].name} practice`}
                    />
                    <p className="ability-progress">
                      {skill.practice} / {cost} practice
                    </p>
                  </>
                )}
                <p className="ability-hint">{SKILLS[skillId].hint}</p>
                <div className="skill-actions">
                  {pending > 0 ? (
                    <span className="skill-pending">
                      {pending} regular pick{pending === 1 ? "" : "s"} waiting
                    </span>
                  ) : null}
                  {onOpenSkillTree ? (
                    <button
                      type="button"
                      className="pack-button pack-button--small"
                      aria-label={`Open ${SKILLS[skillId].name} tree`}
                      onClick={() => onOpenSkillTree(skillId)}
                    >
                      Tree
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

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
            {interactLabel}
          </button>
          <button
            type="button"
            className="pack-button pack-button--small"
            aria-pressed={game.sneaking}
            onClick={() => onCommand({ type: "toggleSneak" })}
          >
            {sneakLabel}
          </button>
        </div>
        <p className="ability-hint">
          Shift + move to sprint unless that shifted key is bound to another action; the next move
          action catches your breath. Move into a fence, ledge, or rubble to climb or vault.
          Interact studies, reflects, grooms, lifts, forces, or climbs what is next to you. Talk to
          people with Interact, and use an instrument from the Pack to perform for a visible
          audience.
        </p>
      </section>
    </div>
  );
}
