export const ABILITY_IDS = [
  "strength",
  "dexterity",
  "agility",
  "speed",
  "healthiness",
  "musicality",
  "intelligence",
  "wisdom",
  "luck",
  "charisma",
  "looks",
] as const;

export type AbilityId = (typeof ABILITY_IDS)[number];

export interface AbilityInfo {
  name: string;
  hint: string;
}

export const ABILITY_INFO: Record<AbilityId, AbilityInfo> = {
  strength: {
    name: "Strength",
    hint: "Lift heavy objects and carry more than your capacity.",
  },
  dexterity: {
    name: "Dexterity",
    hint: "Land attacks.",
  },
  agility: {
    name: "Agility",
    hint: "Dodge attacks, sneak near creatures, and climb or vault obstacles.",
  },
  speed: {
    name: "Speed",
    hint: "Sprint and keep ahead in a chase.",
  },
  healthiness: {
    name: "Healthiness",
    hint: "Endure hits and eat.",
  },
  musicality: {
    name: "Musicality",
    hint: "Perform for listeners. Training arrives in I9.",
  },
  intelligence: {
    name: "Intelligence",
    hint: "Study desks, books, and notes.",
  },
  wisdom: {
    name: "Wisdom",
    hint: "Reflect at quiet sites and explore new areas.",
  },
  luck: {
    name: "Luck",
    hint: "Take bold checks and land critical successes.",
  },
  charisma: {
    name: "Charisma",
    hint: "Persuade, bargain, and lead. Training arrives in I9.",
  },
  looks: {
    name: "Looks",
    hint: "Groom and make an impression. Training arrives in I9.",
  },
};
