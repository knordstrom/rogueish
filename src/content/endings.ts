import type { GameState } from "../engine/game";

export type EndingId = "bind" | "seal";

export const ENDING_IDS: readonly EndingId[] = ["bind", "seal"];

export const ENDING_TITLES: Record<EndingId, string> = {
  bind: "The Current Bound",
  seal: "The Resonator Sealed",
};

export const FINAL_PART_IDS = [
  "hearth_feast",
  "tempered_ingot",
  "stabilized_essence",
  "taut_bowstring",
  "spark_core",
  "rune_ward",
] as const;

const CRAFTING_CALLINGS = new Set([
  "hearth_cook",
  "garage_smith",
  "hobby_alchemist",
  "basement_fletcher",
  "tinkerer",
  "curio_keeper",
]);

const SIDE_EPILOGUES = [
  ["side_fetch", "The neighbor's fence will stand through the next storm."],
  ["side_deliver", "The supplies you carried keep the scout's first fire lit."],
  ["side_hunt", "The Shallows are quieter than they have been in years."],
  ["side_visit", "The scout finally has a name for the light that returned."],
  ["side_herbs", "The shop's shelves carry a little more green for the winter ahead."],
  [
    "side_package",
    "The parcel reaches the neighbor's door, and the street remembers who carried it.",
  ],
  ["side_medicine", "The medicine you carried keeps the scout's watch a little steadier."],
  [
    "side_deep_hunt",
    "The deeper tunnels are quieter, and the Shallows' families sleep easier for it.",
  ],
  [
    "side_vendor_hunt",
    "The route below the ring is safer, and the shopkeeper's coin purse remembers you.",
  ],
  ["side_resin", "The shopkeeper's roof holds, sealed with resin hauled up from the dark."],
  [
    "side_silk",
    "The neighbor's mended coats keep out a winter that no longer has to be faced alone.",
  ],
  [
    "side_salt",
    "A pinch of cave salt makes the town's winter stores taste like a place worth returning to.",
  ],
] as const;

export function endingEpilogue(
  state: Pick<GameState, "character" | "quests">,
  ending: EndingId,
): string {
  const base =
    ending === "bind"
      ? "The Current folds back into the Hollow Warden's emptied frame. Millbrook's lamps burn steady, the caves breathe, and the ring in the yard closes its eye."
      : "The Resonator closes like a held breath. The way between worlds narrows to a thread of light, and the Last Current settles into the Root.";
  const sideNotes = SIDE_EPILOGUES.filter(([questId]) =>
    state.quests.completed.includes(questId),
  ).map(([, note]) => note);
  const callingNote = CRAFTING_CALLINGS.has(state.character.calling)
    ? "The six crafts you carried down are already becoming the tools of what comes next."
    : "The road back up is shorter than the road down, and the story of the ring travels with you.";

  return [base, ...sideNotes, callingNote].join(" ");
}
