export const NPC_IDS = ["town_neighbor", "town_vendor", "cave_scout"] as const;

export type NpcId = (typeof NPC_IDS)[number];

export type NpcRole = "neighbor" | "vendor" | "scout";

export interface NpcTemplate {
  id: NpcId;
  role: NpcRole;
  glyph: string;
  names: readonly string[];
  dialogueId: string;
  vendorId?: string;
}

export const NPC_TEMPLATES: Record<NpcId, NpcTemplate> = {
  town_neighbor: {
    id: "town_neighbor",
    role: "neighbor",
    glyph: "@",
    names: ["Mara", "Tamsin", "Elsie", "Rowan", "Nell"],
    dialogueId: "town_neighbor",
  },
  town_vendor: {
    id: "town_vendor",
    role: "vendor",
    glyph: "@",
    names: ["Bram", "Odo", "Jory", "Perrin", "Sabel"],
    dialogueId: "town_vendor",
    vendorId: "town_vendor",
  },
  cave_scout: {
    id: "cave_scout",
    role: "scout",
    glyph: "@",
    names: ["Kel", "Sable", "Wren", "Talo", "Iri"],
    dialogueId: "cave_scout",
  },
};

export function getNpcTemplate(id: string): NpcTemplate | undefined {
  return Object.hasOwn(NPC_TEMPLATES, id)
    ? (NPC_TEMPLATES as Record<string, NpcTemplate>)[id]
    : undefined;
}
