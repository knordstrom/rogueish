import type { QuestXpBand } from "./advancement";
import type { ItemTag } from "./items";
import type { MonsterId } from "./monsters";
import type { SkillId } from "./skills";
import type { SpecialSite } from "../engine/cave";
import type { Tile } from "../engine/tiles";
import type { NpcId } from "./npcs";

export type QuestObjectiveType =
  "visit" | "talk" | "collect" | "kill" | "deliver" | "skill" | "craft";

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
  recipeId?: string;
  itemTag?: ItemTag;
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
  completionText?: string;
  act?: number;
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
  emberfall: {
    id: "emberfall",
    name: "The Emberfall Table",
    summary:
      "The first crossing opens onto a settlement in the Under. Someone there still knows how to make a meal.",
    hint: "Reach the settlement of Emberfall in the second cave.",
    autoStart: true,
    prerequisites: ["first_crossing"],
    objectives: [
      {
        id: "reach_emberfall",
        text: "Reach the settlement of Emberfall",
        type: "visit",
        count: 1,
        site: "settlement",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "field_ration",
      itemCount: 2,
      coins: 20,
    },
    act: 2,
  },
  emberfall_kitchen: {
    id: "emberfall_kitchen",
    name: "The Emberfall Kitchen",
    summary:
      "Emberfall's kitchen has stood cold too long. Cook something warm and prove the hearth still works.",
    hint: "Cook any meal at Emberfall's kitchen or campfire.",
    autoStart: true,
    prerequisites: ["emberfall"],
    objectives: [
      {
        id: "cook_in_emberfall",
        text: "Cook a meal",
        type: "craft",
        count: 1,
        skillId: "cooking",
        site: "settlement",
        itemTag: "meal",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "wild_herbs",
      itemCount: 2,
      coins: 10,
    },
  },
  emberfall_forge: {
    id: "emberfall_forge",
    name: "The Emberfall Forge",
    summary:
      "A forge needs a first spark. Forge a weapon at Emberfall and show the settlement it can still make iron.",
    hint: "Forge a weapon at Emberfall's forge.",
    autoStart: true,
    prerequisites: ["emberfall"],
    objectives: [
      {
        id: "forge_in_emberfall",
        text: "Forge a weapon",
        type: "craft",
        count: 1,
        skillId: "weaponsmithing",
        site: "settlement",
        itemTag: "weapon",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "iron_ore",
      itemCount: 2,
      coins: 10,
    },
  },
  current_falters: {
    id: "current_falters",
    name: "The Failing Current",
    summary:
      "The hearth and forge burn again, but the lights in Millbrook flicker and the caves run thin. Tell both sides what you have seen.",
    hint: "Speak with the neighbor in Millbrook and the scout in the first cave.",
    autoStart: true,
    prerequisites: ["emberfall_kitchen", "emberfall_forge"],
    objectives: [
      {
        id: "tell_millbrook",
        text: "Tell the neighbor in Millbrook",
        type: "talk",
        count: 1,
        npcId: "town_neighbor",
      },
      {
        id: "tell_scout",
        text: "Tell the scout in the first cave",
        type: "talk",
        count: 1,
        npcId: "cave_scout",
      },
    ],
    reward: {
      xpBand: "major",
      itemId: "cave_mushroom",
      itemCount: 3,
      coins: 25,
    },
    act: 3,
  },
  hold_the_line: {
    id: "hold_the_line",
    name: "Hold the Line",
    summary:
      "Outages sweep Millbrook while the caves flood. Build a device and a ward for the people on both sides, and learn who is pulling the Current away.",
    hint: "Craft an electronics device and an enchanting ward.",
    autoStart: true,
    prerequisites: ["current_falters"],
    objectives: [
      {
        id: "build_device",
        text: "Craft an electronics device",
        type: "craft",
        count: 1,
        skillId: "electronics",
        itemTag: "device",
      },
      {
        id: "make_ward",
        text: "Craft an enchanting ward",
        type: "craft",
        count: 1,
        skillId: "enchanting",
        itemTag: "ward",
      },
    ],
    reward: {
      xpBand: "major",
      itemId: "crystal_shard",
      itemCount: 3,
      coins: 40,
    },
    completionText:
      "The Hollow Warden is drawing the Current into the Resonator below. Both worlds must be held while you go down.",
    act: 4,
  },
  the_unmaking: {
    id: "the_unmaking",
    name: "The Unmaking",
    summary:
      "Six crafts, six tier-2 finale parts, and one way down. Bring the Hearth feast, Tempered ingot, Stabilized essence, Taut bowstring, Spark core, and Rune ward to the Resonator beneath the Root.",
    hint: "Craft each tier-2 finale part at its station, then reach the Resonator. The journal lists each part's skill, station, and recipe source.",
    autoStart: true,
    prerequisites: ["hold_the_line"],
    objectives: [
      {
        id: "hearth_feast",
        text: "Hearth feast — Cooking tier 2 at a Kitchen (Cooking tree tier 2; cave mushrooms, wild herbs, field ration)",
        type: "collect",
        count: 1,
        itemId: "hearth_feast",
      },
      {
        id: "tempered_ingot",
        text: "Tempered ingot — Weaponsmithing tier 2 at a Forge (Weaponsmithing tree tier 2; iron ore, scrap metal)",
        type: "collect",
        count: 1,
        itemId: "tempered_ingot",
      },
      {
        id: "stabilized_essence",
        text: "Stabilized essence — Alchemy tier 2 at an Alchemy bench or cave lab (Alchemy tree tier 2; cave mushroom, wild herbs, empty bottle)",
        type: "collect",
        count: 1,
        itemId: "stabilized_essence",
      },
      {
        id: "taut_bowstring",
        text: "Taut bowstring — Projectile Crafting tier 2 at a Fletching bench or workbench (Projectile Crafting tree tier 2; sinew, linen bandage)",
        type: "collect",
        count: 1,
        itemId: "taut_bowstring",
      },
      {
        id: "spark_core",
        text: "Spark core — Electronics tier 2 at a Powered workbench (Electronics tree tier 2; crystal shard, scrap metal, copper wire)",
        type: "collect",
        count: 1,
        itemId: "spark_core",
      },
      {
        id: "rune_ward",
        text: "Rune ward — Enchanting tier 2 at a Ley site (Enchanting tree tier 2; crystal shard, rune shard, copper wire)",
        type: "collect",
        count: 1,
        itemId: "rune_ward",
      },
      {
        id: "reach_resonator",
        text: "Reach the Resonator beneath the Root",
        type: "visit",
        count: 1,
        site: "resonator",
      },
    ],
    reward: {
      xpBand: "major",
      itemId: "crystal_shard",
      itemCount: 6,
      coins: 80,
    },
    completionText: "The six parts hum in tune. The Warden waits beside the Resonator.",
  },
  face_the_warden: {
    id: "face_the_warden",
    name: "Face the Warden",
    summary:
      "The Resonator is open and the Hollow Warden is waiting. What happens to the Current is your choice.",
    hint: "Speak with the Hollow Warden at the Resonator.",
    autoStart: true,
    prerequisites: ["the_unmaking"],
    objectives: [
      {
        id: "meet_warden",
        text: "Speak with the Hollow Warden",
        type: "talk",
        count: 1,
        npcId: "hollow_warden",
      },
    ],
    reward: {
      xpBand: "major",
      itemId: "crystal_shard",
      itemCount: 4,
      coins: 100,
    },
    completionText:
      "The Hollow Warden turns from the Resonator and asks what you will do with the Current.",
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
