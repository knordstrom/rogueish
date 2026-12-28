import type { ItemDefinition, ItemTag } from "./items";

export type ItemGlyphClass =
  | "scroll"
  | "potion"
  | "money"
  | "food"
  | "handWeapon"
  | "missileWeapon"
  | "missile"
  | "rock"
  | "armor"
  | "amulet"
  | "tool"
  | "wand"
  | "ring"
  | "instrument"
  | "book"
  | "bracer";

/**
 * ADOM's item-symbol classes. The map uses these glyphs for ground items so
 * they can be read without opening the legend.
 */
export const ITEM_GLYPHS = {
  scroll: "?",
  potion: "!",
  money: "$",
  food: "%",
  handWeapon: "(",
  missileWeapon: "}",
  missile: "/",
  rock: "*",
  armor: "[",
  amulet: "'",
  tool: "]",
  wand: "\\",
  ring: "=",
  instrument: "{",
  book: '"',
  bracer: "~",
} as const satisfies Record<ItemGlyphClass, string>;

function hasAny(tags: ReadonlySet<ItemTag>, candidates: readonly ItemTag[]): boolean {
  return candidates.some((tag) => tags.has(tag));
}

/**
 * Classify an item into the ADOM item-symbol class that best matches its
 * content tags. More specific classes win over general ones: a bag is a tool
 * rather than a necklace, a thrown stone is a rock rather than ammunition, and
 * a healing wand is a wand rather than a tool.
 */
export function itemGlyphClass(definition: ItemDefinition): ItemGlyphClass {
  const tags = new Set<ItemTag>(definition.tags);

  if (tags.has("scroll")) return "scroll";
  if (tags.has("potion")) return "potion";
  if (tags.has("money")) return "money";
  if (tags.has("food")) return "food";
  if (tags.has("wand")) return "wand";
  if (tags.has("instrument")) return "instrument";
  if (tags.has("ring")) return "ring";
  if (tags.has("book")) return "book";
  if (tags.has("bracer")) return "bracer";
  if (tags.has("bag")) return "tool";
  if (tags.has("charm")) return "amulet";
  if (tags.has("body")) return "armor";
  if (definition.ranged !== undefined || tags.has("ranged")) return "missileWeapon";
  if (tags.has("stone")) return "rock";
  if (hasAny(tags, ["ammo", "arrow", "bolt", "projectile"])) return "missile";
  if (tags.has("weapon")) return "handWeapon";

  return "tool";
}

/** Use the tool glyph for a missing definition so an unknown stack is still drawn. */
export function itemGlyph(definition: ItemDefinition | undefined): string {
  return definition ? ITEM_GLYPHS[itemGlyphClass(definition)] : ITEM_GLYPHS.tool;
}
