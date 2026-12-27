import { ADVANCEMENT } from "../content/advancement";
import { getRecipeDefinition } from "../content/recipes";
import { getSkillInfo } from "../content/skills";
import type { SkillId, SkillNode } from "../content/skills";
import { effectiveSkillCheckBonus } from "../engine/classes";
import { canChooseSkillNode, nextSkillLevelCost, regularPickTiers } from "../engine/skills";
import type { Command } from "../engine/commands";
import type { GameState } from "../engine/game";
import { useDialogFocus } from "../ui/useDialogFocus";

type SkillTreeOverlayProps = {
  game: GameState;
  skillId: SkillId;
  onCommand: (command: Command) => void;
  onClose: () => void;
};

function pickStatus(game: GameState, skillId: SkillId, node: SkillNode): string {
  const skill = game.character.skills[skillId];
  const info = getSkillInfo(skillId);
  const picked = [...Object.values(skill.picks.regular), ...skill.picks.insight];

  if (picked.includes(node.id)) {
    return "Chosen";
  }

  if (skill.level < ADVANCEMENT.skills.tierLevels[node.tier - 1]!) {
    return `Opens at skill level ${ADVANCEMENT.skills.tierLevels[node.tier - 1]}`;
  }

  const missing = node.prerequisites.filter((prerequisite) => !picked.includes(prerequisite));

  if (missing.length > 0) {
    return "Requires an earlier node in this branch";
  }

  if (canChooseSkillNode(skill, skillId, node.id, "regular", game.character.insight)) {
    return "Available for your regular pick";
  }

  if (canChooseSkillNode(skill, skillId, node.id, "insight", game.character.insight)) {
    return "Available with insight";
  }

  if (info?.exclusiveTiers.includes(node.tier)) {
    return "Closed by the exclusive choice";
  }

  return "Requires insight";
}

export function SkillTreeOverlay({ game, skillId, onCommand, onClose }: SkillTreeOverlayProps) {
  const info = getSkillInfo(skillId);
  const skill = game.character.skills[skillId];
  const dialogRef = useDialogFocus<HTMLDivElement>({
    active: Boolean(info && skill),
    onEscape: onClose,
  });

  if (!info || !skill) {
    return null;
  }

  const cost = nextSkillLevelCost(skill);
  const pendingRegular = regularPickTiers(skill);
  const insight = game.character.insight;

  return (
    <div
      ref={dialogRef}
      className="overlay skill-tree-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-tree-heading"
      aria-describedby="skill-tree-description"
      tabIndex={-1}
    >
      <div className="overlay-panel skill-tree-panel">
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Skill tree</p>
            <h2 id="skill-tree-heading">{info.name}</h2>
            <p id="skill-tree-description" className="overlay-copy">
              {info.hint}
            </p>
          </div>
          <button type="button" className="overlay-close" onClick={onClose}>
            Close
          </button>
        </header>

        <dl className="skill-tree-stats">
          <div>
            <dt>Level</dt>
            <dd>
              {skill.level} / {ADVANCEMENT.skills.maxLevel}
            </dd>
          </div>
          <div>
            <dt>Practice</dt>
            <dd>{cost === null ? "Max level" : `${skill.practice} / ${cost}`}</dd>
          </div>
          <div>
            <dt>Check bonus</dt>
            <dd>+{effectiveSkillCheckBonus(game.character, skillId)}</dd>
          </div>
          <div>
            <dt>Insight</dt>
            <dd>{insight}</dd>
          </div>
        </dl>
        <p className="wizard-copy">
          Each level improves every check with this skill. Each newly opened tier grants one regular
          pick; insight can buy one extra pick in an open, non-exclusive tier.
          {pendingRegular.length > 0
            ? ` Regular picks waiting: ${pendingRegular.join(", ")}.`
            : " No regular picks are waiting."}
        </p>

        <div className="skill-tree-tiers">
          {ADVANCEMENT.skills.tierLevels.map((tierLevel, tierIndex) => {
            const tier = tierIndex + 1;
            const nodes = info.tree.filter((node) => node.tier === tier);
            const exclusive = info.exclusiveTiers.includes(tier);
            const open = skill.level >= tierLevel;

            return (
              <section
                key={tier}
                className={`skill-tree-tier${open ? " skill-tree-tier--open" : ""}`}
                aria-labelledby={`skill-tree-tier-${tier}`}
              >
                <header className="skill-tree-tier-header">
                  <h3 id={`skill-tree-tier-${tier}`}>
                    Tier {tier} {exclusive ? "(exclusive)" : ""}
                  </h3>
                  <span>{open ? "Open" : `Opens at level ${tierLevel}`}</span>
                </header>
                <div className="skill-tree-nodes">
                  {nodes.map((node) => {
                    const chosen = [
                      ...Object.values(skill.picks.regular),
                      ...skill.picks.insight,
                    ].includes(node.id);
                    const canRegular = canChooseSkillNode(
                      skill,
                      skillId,
                      node.id,
                      "regular",
                      insight,
                    );
                    const canInsight = canChooseSkillNode(
                      skill,
                      skillId,
                      node.id,
                      "insight",
                      insight,
                    );

                    return (
                      <article
                        key={node.id}
                        className={`skill-node${chosen ? " skill-node--chosen" : ""}`}
                      >
                        <h4>{node.name}</h4>
                        <p>{node.description}</p>
                        <p className="skill-node-effect">
                          Skill checks +{ADVANCEMENT.skills.nodeCheckBonuses[tier - 1]}
                        </p>
                        {node.recipes && node.recipes.length > 0 ? (
                          <p className="skill-node-effect">
                            Unlocks:{" "}
                            {node.recipes
                              .map((recipeId) => getRecipeDefinition(recipeId)?.name ?? recipeId)
                              .join(", ")}
                          </p>
                        ) : null}
                        <p className="skill-node-status">{pickStatus(game, skillId, node)}</p>
                        <div className="skill-node-actions">
                          {chosen ? (
                            <span className="skill-node-chosen">Chosen</span>
                          ) : (
                            <>
                              {canRegular ? (
                                <button
                                  type="button"
                                  className="pack-button pack-button--small"
                                  aria-label={`Choose ${node.name}`}
                                  onClick={() =>
                                    onCommand({
                                      type: "chooseSkillNode",
                                      skillId,
                                      nodeId: node.id,
                                      mode: "regular",
                                    })
                                  }
                                >
                                  Choose
                                </button>
                              ) : null}
                              {canInsight ? (
                                <button
                                  type="button"
                                  className="pack-button pack-button--small"
                                  aria-label={`Use insight for ${node.name}`}
                                  onClick={() =>
                                    onCommand({
                                      type: "chooseSkillNode",
                                      skillId,
                                      nodeId: node.id,
                                      mode: "insight",
                                    })
                                  }
                                >
                                  Use insight
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
