import type { QuestXpBand } from "./advancement";
import type { MonsterId } from "./monsters";
import type { SkillId } from "./skills";
import type { SpecialSite } from "../engine/cave";
import type { Tile } from "../engine/tiles";
import type { NpcId } from "./npcs";

export type QuestObjectiveType = "visit" | "talk" | "collect" | "kill" | "deliver" | "skill";

export interface QuestObjective {
  id: string;
  text: string;
  type: QuestObjectiveType;
  count: number;
  areaId?: string;
  site?: SpecialSite;
  tile?: Tile;
  npcId?: string;
  itemId?: string;
  requiresItemId?: string;
  species?: MonsterId;
  skillId?: SkillId;
}

export interface QuestReward {
  xpBand: QuestXpBand;
  itemId: string;
  itemCount: number;
  coins: number;
}

export interface QuestDefinition {
  id: string;
  name: string;
  summary: string;
  hint: string;
  giverNpcId?: NpcId;
  autoStart?: boolean;
  prerequisites: string[];
  objectives: QuestObjective[];
  reward: QuestReward;
  completionEffect?: "activatePortal";
}

export const MAIN_QUESTS: Record<string, QuestDefinition> = {
  ring_in_the_yard: {
    id: "ring_in_the_yard",
    name: "The Ring in the Yard",
    summary:
      "The storm left a ring of strange metal in the yard. Grandmother's notes are still in the house, and they may explain it.",
    hint: "Search the house for grandmother's notes, then bring them to the ring in the backyard.",
    autoStart: true,
    prerequisites: [],
    objectives: [
      {
        id: "find_notes",
        text: "Find grandmother's notes in the house",
        type: "collect",
        count: 1,
        itemId: "grandmothers_notes",
      },
      {
        id: "wake_ring",
        text: "Take the notes to the ring in the yard",
        type: "visit",
        count: 1,
        tile: "portal",
        requiresItemId: "grandmothers_notes",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "field_ration",
      itemCount: 2,
      coins: 15,
    },
    completionEffect: "activatePortal",
  },
  first_crossing: {
    id: "first_crossing",
    name: "First Crossing",
    summary:
      "The ring is awake. Cross into the Under and find someone who knows what has happened below.",
    hint: "Step through the ring and find the scout in the first cave.",
    autoStart: true,
    prerequisites: ["ring_in_the_yard"],
    objectives: [
      {
        id: "enter_the_under",
        text: "Cross the active ring",
        type: "visit",
        count: 1,
        areaId: "cave-1",
      },
      {
        id: "meet_scout",
        text: "Speak with the scout in the first cave",
        type: "talk",
        count: 1,
        npcId: "cave_scout",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "cave_mushroom",
      itemCount: 2,
      coins: 10,
    },
  },
};

export interface SideQuestTemplate {
  id: "side_fetch" | "side_deliver" | "side_hunt" | "side_visit";
  name: string;
  summary: string;
  hint: string;
  giverNpcId: NpcId;
  prerequisites: string[];
  objectiveType: QuestObjectiveType;
  count: number;
  itemPool?: readonly string[];
  deliverNpcId?: NpcId;
  site?: SpecialSite;
  xpBand: QuestXpBand;
  rewardItemId: string;
  rewardItemCount: number;
  coins: number;
}

export const SIDE_QUEST_TEMPLATES: Record<SideQuestTemplate["id"], SideQuestTemplate> = {
  side_fetch: {
    id: "side_fetch",
    name: "A Neighbor's Errand",
    summary: "A neighbor needs a small favor. Take it to them in town.",
    hint: "Ask the neighbor in town whether they need a hand.",
    giverNpcId: "town_neighbor",
    prerequisites: [],
    objectiveType: "deliver",
    count: 2,
    itemPool: ["field_ration", "candle", "throwing_stone"],
    deliverNpcId: "town_neighbor",
    xpBand: "minor",
    rewardItemId: "linen_bandage",
    rewardItemCount: 2,
    coins: 8,
  },
  side_deliver: {
    id: "side_deliver",
    name: "Supplies for the Scout",
    summary: "The town shopkeeper needs supplies carried to the scout beyond the ring.",
    hint: "Bring the supplies to the scout in the first cave.",
    giverNpcId: "town_vendor",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 1,
    itemPool: ["field_ration", "candle", "throwing_stone"],
    deliverNpcId: "cave_scout",
    xpBand: "standard",
    rewardItemId: "cave_mushroom",
    rewardItemCount: 2,
    coins: 12,
  },
  side_hunt: {
    id: "side_hunt",
    name: "Quiet the Shallows",
    summary: "The scout needs one less creature near the first cave.",
    hint: "Defeat a creature in the Under.",
    giverNpcId: "cave_scout",
    prerequisites: ["first_crossing"],
    objectiveType: "kill",
    count: 1,
    xpBand: "standard",
    rewardItemId: "field_ration",
    rewardItemCount: 2,
    coins: 12,
  },
  side_visit: {
    id: "side_visit",
    name: "Find Emberfall",
    summary: "The scout wants to hear that Emberfall is still standing.",
    hint: "Reach Emberfall in the Under.",
    giverNpcId: "cave_scout",
    prerequisites: ["first_crossing"],
    objectiveType: "visit",
    count: 1,
    site: "settlement",
    xpBand: "standard",
    rewardItemId: "linen_bandage",
    rewardItemCount: 2,
    coins: 15,
  },
};

export const SIDE_QUEST_IDS = Object.keys(SIDE_QUEST_TEMPLATES).sort();
