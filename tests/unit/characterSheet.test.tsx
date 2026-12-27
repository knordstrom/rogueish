import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CharacterPane } from "../../src/components/CharacterPane";
import { CharacterSheet } from "../../src/components/CharacterSheet";
import { createCharacter } from "../../src/engine/character";
import { makeArena } from "./combatUtils";

describe("character sheet", () => {
  it("shows every ability with progress and its training hint", () => {
    const state = makeArena();
    const onCommand = vi.fn();
    render(<CharacterSheet game={state} onCommand={onCommand} />);

    const strength = screen.getByTestId("ability-strength");
    expect(strength).toHaveTextContent("Strength");
    expect(strength).toHaveTextContent("Lift heavy objects");
    expect(strength).toHaveTextContent("0 / 30 practice");

    expect(screen.getByTestId("ability-intelligence")).toHaveTextContent("Study desks");
    expect(screen.getByTestId("ability-charisma")).toHaveTextContent("I9");
    expect(screen.getByTestId("derived-carrying")).toHaveTextContent("5.0 / 20.0");
    expect(screen.getByTestId("derived-movement")).toHaveTextContent("1 step · sprint 2");
    expect(screen.getByText(/no upgrade cap/i)).toBeInTheDocument();
  });

  it("routes the sheet actions to the engine commands", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    render(<CharacterSheet game={makeArena()} onCommand={onCommand} />);

    await user.click(screen.getByRole("button", { name: "Interact (a)" }));
    await user.click(screen.getByRole("button", { name: "Sneak: off (z)" }));

    expect(onCommand).toHaveBeenNthCalledWith(1, { type: "interact" });
    expect(onCommand).toHaveBeenNthCalledWith(2, { type: "toggleSneak" });
  });

  it("shows an empty prompt in the desktop character pane before a run", () => {
    render(<CharacterPane />);
    expect(screen.getByTestId("character-pane")).toHaveTextContent("Start a run to see abilities");
  });

  it("shows the calling, class, all fifteen skills, and routes tree buttons", async () => {
    const user = userEvent.setup();
    const onOpenSkillTree = vi.fn();
    render(
      <CharacterSheet game={makeArena()} onCommand={vi.fn()} onOpenSkillTree={onOpenSkillTree} />,
    );

    expect(screen.getByTestId("class-summary")).toHaveTextContent("Scholar");
    expect(screen.getByTestId("class-summary")).toHaveTextContent("Novice stage 1");
    expect(screen.getByTestId("class-summary")).toHaveTextContent("class XP");

    for (const skill of [
      "cooking",
      "alchemy",
      "electronics",
      "enchanting",
      "weaponsmithing",
      "projectile_crafting",
      "melee",
      "ranged",
      "defense",
      "athletics",
      "stealth",
      "lore",
      "persuasion",
      "performance",
      "survival",
    ]) {
      expect(screen.getByTestId(`skill-${skill}`)).toBeInTheDocument();
    }

    expect(screen.getByTestId("skill-melee")).toHaveTextContent("L1 · +0");
    await user.click(screen.getByRole("button", { name: "Open Melee tree" }));
    expect(onOpenSkillTree).toHaveBeenCalledWith("melee");
  });

  it("offers the Adept specialization choice on the sheet", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const base = makeArena();
    const adept = {
      ...base,
      character: { ...base.character, classRank: 3, classStage: 1 },
    };
    render(<CharacterSheet game={adept} onCommand={onCommand} />);

    await user.click(screen.getByRole("button", { name: "Choose specialization Naturalist" }));
    expect(onCommand).toHaveBeenCalledWith({
      type: "chooseSpecialization",
      specializationId: "scholar_naturalist",
    });
  });

  it("shows sneak and over-capacity state on the sheet", () => {
    const base = makeArena();
    const heavy = {
      ...base,
      sneaking: true,
      character: {
        ...createCharacter(),
        abilities: {
          ...createCharacter().abilities,
          strength: { value: 10, practice: 0 },
        },
      },
      inventory: Array.from({ length: 5 }, () => ({
        id: "iron_maul" as const,
        count: 1,
        quality: "plain" as const,
      })),
    };
    render(<CharacterSheet game={heavy} onCommand={vi.fn()} />);

    const sheet = screen.getByTestId("character-sheet");
    expect(within(sheet).getByTestId("derived-carrying")).toHaveTextContent("over capacity");
    expect(within(sheet).getByTestId("derived-movement")).toHaveTextContent("sneak 1");
    expect(screen.getByRole("button", { name: "Sneak: on (z)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
