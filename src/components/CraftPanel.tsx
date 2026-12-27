import { baseChallenge } from "../engine/abilities";
import { recipeCheckLabel, recipeStatus, stationNames } from "../engine/crafting";
import type { RecipeDefinition } from "../content/recipes";
import { CRAFTING_RECIPE_LIST, recipeSkillLabel } from "../content/recipes";
import { getItemDefinition } from "../content/items";
import type { GameState } from "../engine/game";

type CraftPanelProps = {
  game: GameState;
  onCraft: (recipeId: string) => void;
};

const SKILL_ORDER = [
  "cooking",
  "weaponsmithing",
  "alchemy",
  "projectile_crafting",
  "electronics",
  "enchanting",
] as const;

function RecipeCard({
  game,
  recipe,
  onCraft,
}: {
  game: GameState;
  recipe: RecipeDefinition;
  onCraft: (recipeId: string) => void;
}) {
  const status = recipeStatus(game, recipe);
  const output = getItemDefinition(recipe.output);
  const station = stationNames(recipe);

  return (
    <article className="recipe-card" data-testid={`recipe-${recipe.id}`}>
      <header className="recipe-header">
        <h3>{recipe.name}</h3>
        <span className="recipe-tier">Tier {recipe.recipeTier}</span>
      </header>
      <p className="recipe-check">
        {recipeCheckLabel(recipe)} · DC {baseChallenge(recipe.difficulty)}
      </p>
      <p className="recipe-station">
        Station: {station}{" "}
        <span className="recipe-station-status">
          {status.nearby ? "nearby" : status.portable ? "using portable kit" : "not nearby"}
        </span>
      </p>
      <ul className="recipe-inputs">
        {status.inputs.map((input) => (
          <li key={input.label} className={input.met ? "" : "recipe-input-missing"}>
            {input.label} {input.have}/{input.need}
          </li>
        ))}
      </ul>
      <p className="recipe-output">
        Makes {output?.name ?? recipe.output}
        {recipe.outputCount > 1 ? ` ×${recipe.outputCount}` : ""}
        {recipe.finalePart ? " · finale part" : ""}
      </p>
      <button
        type="button"
        className="pack-button pack-button--small recipe-craft"
        aria-label={`Craft ${recipe.name}`}
        disabled={!status.canCraft}
        title={status.reasons.length > 0 ? status.reasons.join(" ") : undefined}
        onClick={() => onCraft(recipe.id)}
      >
        Craft
      </button>
      {status.reasons.length > 0 ? (
        <p className="recipe-reasons">{status.reasons.join(" ")}</p>
      ) : null}
    </article>
  );
}

export function CraftPanel({ game, onCraft }: CraftPanelProps) {
  const known = new Set(game.knownRecipes);
  const recipes = CRAFTING_RECIPE_LIST.filter((recipe) => known.has(recipe.id));

  return (
    <div className="craft-panel" data-testid="craft-panel">
      <h2>Craft</h2>
      <p className="craft-copy">
        Known recipes, with the exact station and check. Work near a kitchen, campfire, garage,
        forge, alchemy bench, cave lab, fletching bench, or workbench. Practice raises the skill
        automatically; tree picks unlock more recipes.
      </p>
      {SKILL_ORDER.map((skill) => {
        const skillRecipes = recipes.filter((recipe) => recipe.skill === skill);

        if (skillRecipes.length === 0) {
          return null;
        }

        return (
          <section key={skill} className="craft-group" aria-labelledby={`craft-${skill}`}>
            <h3 id={`craft-${skill}`}>{recipeSkillLabel(skill)}</h3>
            <div className="recipe-list">
              {skillRecipes.map((recipe) => (
                <RecipeCard key={recipe.id} game={game} recipe={recipe} onCraft={onCraft} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
