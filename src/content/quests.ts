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
  the_still_shrine: {
    id: "the_still_shrine",
    name: "The Still Shrine",
    summary:
      "The scout has marked a shrine off the old galleries that still keeps a light. See what answers there.",
    hint: "Reach the Still Shrine in the caves.",
    autoStart: true,
    prerequisites: ["first_crossing"],
    objectives: [
      {
        id: "reach_shrine",
        text: "Reach the Still Shrine",
        type: "visit",
        count: 1,
        site: "shrine",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "bitterroot_tonic",
      itemCount: 2,
      coins: 20,
    },
    completionText:
      "The shrine's flame bends toward you and steadies. Something below has noticed.",
  },
  the_sunken_mirror: {
    id: "the_sunken_mirror",
    name: "The Sunken Mirror",
    summary:
      "At the bottom of the Drowned Galleries, a lake keeps a reflection that does not match the ceiling. Find what lies beneath the stone lip.",
    hint: "Reach the Sunken Mirror in the caves.",
    autoStart: true,
    prerequisites: ["emberfall"],
    objectives: [
      {
        id: "reach_lake",
        text: "Reach the Sunken Mirror",
        type: "visit",
        count: 1,
        site: "lake",
      },
    ],
    reward: {
      xpBand: "standard",
      itemId: "cave_pearl",
      itemCount: 1,
      coins: 30,
    },
    completionText:
      "The water stills long enough to show your own face, and then the dark behind it.",
  },
  the_hollow_nest: {
    id: "the_hollow_nest",
    name: "The Hollow Nest",
    summary:
      "Below the Rooted Deep, something has built a nest out of old iron and shed bone. The scout wants it seen before it grows.",
    hint: "Reach the Hollow Nest in the caves.",
    autoStart: true,
    prerequisites: ["current_falters"],
    objectives: [
      {
        id: "reach_nest",
        text: "Reach the Hollow Nest",
        type: "visit",
        count: 1,
        site: "nest",
      },
    ],
    reward: {
      xpBand: "major",
      itemId: "chitin_jerkin",
      itemCount: 1,
      coins: 40,
    },
    completionText:
      "The nest is empty, but the walls remember warmth. Whatever made it is not far.",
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

export type SideQuestTemplateId =
  | "side_fetch"
  | "side_deliver"
  | "side_hunt"
  | "side_visit"
  | "side_herbs"
  | "side_package"
  | "side_medicine"
  | "side_deep_hunt"
  | "side_vendor_hunt"
  | "side_resin"
  | "side_silk"
  | "side_salt";

export interface SideQuestTemplate {
  id: SideQuestTemplateId;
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
  side_herbs: {
    id: "side_herbs",
    name: "A Bundle for the Shop",
    summary: "The neighbor wants a bundle of cave greens carried to the shopkeeper in Millbrook.",
    hint: "Bring wild herbs, cave mushrooms, or hardwood to the shopkeeper in town.",
    giverNpcId: "town_neighbor",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 1,
    itemPool: ["wild_herbs", "cave_mushroom", "hardwood"],
    deliverNpcId: "town_vendor",
    xpBand: "minor",
    rewardItemId: "spore_bread",
    rewardItemCount: 2,
    coins: 10,
  },
  side_package: {
    id: "side_package",
    name: "A Parcel for the Neighbor",
    summary: "The shopkeeper has a parcel that should go to the neighbor down the street.",
    hint: "Deliver the parcel to the neighbor in town.",
    giverNpcId: "town_vendor",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 2,
    itemPool: ["spore_bread", "smoked_eel", "cave_salt"],
    deliverNpcId: "town_neighbor",
    xpBand: "minor",
    rewardItemId: "linen_bandage",
    rewardItemCount: 2,
    coins: 8,
  },
  side_medicine: {
    id: "side_medicine",
    name: "Medicine for the Scout",
    summary: "The neighbor has a poultice and tea ready for the scout beyond the ring.",
    hint: "Bring a bandage or herbal tea to the scout in the first cave.",
    giverNpcId: "town_neighbor",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 1,
    itemPool: ["linen_bandage", "herbal_tea"],
    deliverNpcId: "cave_scout",
    xpBand: "standard",
    rewardItemId: "glowcap",
    rewardItemCount: 2,
    coins: 12,
  },
  side_deep_hunt: {
    id: "side_deep_hunt",
    name: "Quiet the Deeper Tunnels",
    summary: "The scout wants three more creatures cleared from the tunnels below the entrance.",
    hint: "Defeat three creatures in the Under.",
    giverNpcId: "cave_scout",
    prerequisites: ["first_crossing"],
    objectiveType: "kill",
    count: 3,
    xpBand: "standard",
    rewardItemId: "smoked_eel",
    rewardItemCount: 2,
    coins: 18,
  },
  side_vendor_hunt: {
    id: "side_vendor_hunt",
    name: "A Contract for the Dark",
    summary: "The shopkeeper is paying for two creatures cleared from the route below the ring.",
    hint: "Defeat two creatures in the Under.",
    giverNpcId: "town_vendor",
    prerequisites: ["first_crossing"],
    objectiveType: "kill",
    count: 2,
    xpBand: "standard",
    rewardItemId: "bone_knife",
    rewardItemCount: 1,
    coins: 20,
  },
  side_resin: {
    id: "side_resin",
    name: "Resin for Repairs",
    summary:
      "The shopkeeper needs two lumps of cave resin to seal a leaking roof before the next storm.",
    hint: "Bring two lumps of cave resin to the shopkeeper in town.",
    giverNpcId: "town_vendor",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 2,
    itemPool: ["resin_lump"],
    deliverNpcId: "town_vendor",
    xpBand: "standard",
    rewardItemId: "miners_hat",
    rewardItemCount: 1,
    coins: 12,
  },
  side_silk: {
    id: "side_silk",
    name: "Warm Threads",
    summary:
      "The neighbor wants two lengths of nest-silk to mend winter coats before the cold settles in.",
    hint: "Bring two lengths of silk wrap to the neighbor in town.",
    giverNpcId: "town_neighbor",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 2,
    itemPool: ["silk_wrap"],
    deliverNpcId: "town_neighbor",
    xpBand: "standard",
    rewardItemId: "linen_bandage",
    rewardItemCount: 2,
    coins: 12,
  },
  side_salt: {
    id: "side_salt",
    name: "Salt for the Cellar",
    summary:
      "The scout wants two pinches of cave salt sent up to the shopkeeper for the town's winter stores.",
    hint: "Bring two pinches of cave salt to the shopkeeper in town.",
    giverNpcId: "cave_scout",
    prerequisites: ["first_crossing"],
    objectiveType: "deliver",
    count: 2,
    itemPool: ["cave_salt"],
    deliverNpcId: "town_vendor",
    xpBand: "standard",
    rewardItemId: "bitterroot_tonic",
    rewardItemCount: 1,
    coins: 18,
  },
};

export const SIDE_QUEST_IDS = Object.keys(SIDE_QUEST_TEMPLATES).sort();
