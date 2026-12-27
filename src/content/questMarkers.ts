export type QuestMarkerKind = "available" | "turnin";

export const QUEST_MARKERS: Record<
  QuestMarkerKind,
  { glyph: string; label: string; color: string }
> = {
  available: { glyph: "!", label: "Quest available", color: "#ffd166" },
  turnin: { glyph: "?", label: "Quest turn-in", color: "#8fe7ff" },
};
