import { ABILITY_INFO } from "./abilities";
import type { AbilityId } from "./abilities";
import { getItemDefinition } from "./items";
import { SKILLS } from "./skills";
import type { SkillId } from "./skills";

export const CALLING_IDS = [
  "tinkerer",
  "hearth_cook",
  "hobby_alchemist",
  "curio_keeper",
  "garage_smith",
  "basement_fletcher",
  "street_musician",
  "scholar",
  "athlete",
  "scrounger",
] as const;

export type CallingId = (typeof CALLING_IDS)[number];

export interface SpecializationSignature {
  id: string;
  name: string;
  description: string;
  effect: { type: "skillCheck"; skill: SkillId };
}

export interface SpecializationInfo {
  id: string;
  name: string;
  description: string;
  signature?: SpecializationSignature;
}

export interface CallingStartingItem {
  itemId: string;
  count: number;
}

export interface CallingInfo {
  id: CallingId;
  name: string;
  description: string;
  favoredSkills: SkillId[];
  favoredAbilities: AbilityId[];
  startingItems: CallingStartingItem[];
  specializations: [SpecializationInfo, SpecializationInfo];
}

function calling(
  id: CallingId,
  name: string,
  description: string,
  favoredSkills: SkillId[],
  favoredAbilities: AbilityId[],
  startingItems: CallingStartingItem[],
  specializations: [SpecializationInfo, SpecializationInfo],
): CallingInfo {
  return {
    id,
    name,
    description,
    favoredSkills,
    favoredAbilities,
    startingItems,
    specializations,
  };
}

export const CALLINGS: Record<CallingId, CallingInfo> = {
  tinkerer: calling(
    "tinkerer",
    "Tinkerer",
    "A maker of small mechanisms who learns faster from clever hands and hard problems.",
    ["electronics"],
    ["intelligence", "dexterity"],
    [
      { itemId: "scrap_metal", count: 2 },
      { itemId: "copper_wire", count: 2 },
      { itemId: "electronics_kit", count: 1 },
    ],
    [
      {
        id: "tinkerer_gadgeteer",
        name: "Gadgeteer",
        description: "Builds practical devices and dependable tools.",
        signature: {
          id: "gadgeteer_field_circuit",
          name: "Field Circuit",
          description: "Electronics checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "electronics" },
        },
      },
      {
        id: "tinkerer_sparkwright",
        name: "Sparkwright",
        description: "Coaxes lightning and motion out of wire and crystal.",
        signature: {
          id: "sparkwright_live_current",
          name: "Live Current",
          description: "Electronics checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "electronics" },
        },
      },
    ],
  ),
  hearth_cook: calling(
    "hearth_cook",
    "Hearth Cook",
    "A patient cook whose meals keep a party moving and whose hands steady others.",
    ["cooking"],
    ["wisdom", "healthiness"],
    [
      { itemId: "field_ration", count: 1 },
      { itemId: "empty_bottle", count: 1 },
      { itemId: "wild_herbs", count: 2 },
      { itemId: "cook_kit", count: 1 },
    ],
    [
      {
        id: "hearth_cook_hearty_cook",
        name: "Hearty Cook",
        description: "Makes meals that nourish and restore.",
        signature: {
          id: "hearty_cook_hearth_hand",
          name: "Hearth Hand",
          description: "Cooking checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "cooking" },
        },
      },
      {
        id: "hearth_cook_trail_cook",
        name: "Trail Cook",
        description: "Makes travel food that keeps well on the road.",
        signature: {
          id: "trail_cook_road_kitchen",
          name: "Road Kitchen",
          description: "Cooking checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "cooking" },
        },
      },
    ],
  ),
  hobby_alchemist: calling(
    "hobby_alchemist",
    "Hobby Alchemist",
    "A careful experimenter with a cellar full of bottles and an eye for reactions.",
    ["alchemy"],
    ["intelligence", "wisdom"],
    [
      { itemId: "empty_bottle", count: 2 },
      { itemId: "cave_mushroom", count: 2 },
      { itemId: "wild_herbs", count: 2 },
      { itemId: "alembic_kit", count: 1 },
    ],
    [
      {
        id: "hobby_alchemist_healer",
        name: "Healer",
        description: "Brews restoratives and soothing draughts.",
        signature: {
          id: "healer_soothing_measure",
          name: "Soothing Measure",
          description: "Alchemy checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "alchemy" },
        },
      },
      {
        id: "hobby_alchemist_poisoner",
        name: "Poisoner",
        description: "Brews venoms and nasty reactions.",
        signature: {
          id: "poisoner_bitter_measure",
          name: "Bitter Measure",
          description: "Alchemy checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "alchemy" },
        },
      },
    ],
  ),
  curio_keeper: calling(
    "curio_keeper",
    "Curio Keeper",
    "A collector of odd relics and older music, always listening for what an object remembers.",
    ["enchanting"],
    ["wisdom", "musicality"],
    [
      { itemId: "lucky_coin", count: 1 },
      { itemId: "copper_wire", count: 2 },
      { itemId: "crystal_shard", count: 2 },
      { itemId: "empty_bottle", count: 2 },
      { itemId: "enchanting_kit", count: 1 },
    ],
    [
      {
        id: "curio_keeper_wardwright",
        name: "Wardwright",
        description: "Makes protective charms and boundaries.",
        signature: {
          id: "wardwright_safe_edge",
          name: "Safe Edge",
          description: "Enchanting checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "enchanting" },
        },
      },
      {
        id: "curio_keeper_wandmaker",
        name: "Wandmaker",
        description: "Makes tools that store and release magic.",
        signature: {
          id: "wandmaker_stored_light",
          name: "Stored Light",
          description: "Enchanting checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "enchanting" },
        },
      },
    ],
  ),
  garage_smith: calling(
    "garage_smith",
    "Garage Smith",
    "A hard-handed smith who trusts weight, heat, and a well-kept edge.",
    ["weaponsmithing"],
    ["strength", "healthiness"],
    [
      { itemId: "scrap_metal", count: 2 },
      { itemId: "iron_ore", count: 2 },
      { itemId: "forge_kit", count: 1 },
    ],
    [
      {
        id: "garage_smith_bladesmith",
        name: "Bladesmith",
        description: "Makes keen, balanced weapons.",
        signature: {
          id: "bladesmith_keen_edge",
          name: "Keen Edge",
          description: "Weaponsmithing checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "weaponsmithing" },
        },
      },
      {
        id: "garage_smith_hammerhand",
        name: "Hammerhand",
        description: "Makes heavy tools and crushing weapons.",
        signature: {
          id: "hammerhand_true_weight",
          name: "True Weight",
          description: "Weaponsmithing checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "weaponsmithing" },
        },
      },
    ],
  ),
  basement_fletcher: calling(
    "basement_fletcher",
    "Basement Fletcher",
    "A patient maker of bows, slings, and ammunition who knows exactly where a shot lands.",
    ["projectile_crafting"],
    ["dexterity", "luck"],
    [
      { itemId: "pocket_knife", count: 1 },
      { itemId: "throwing_stone", count: 2 },
      { itemId: "hardwood", count: 4 },
      { itemId: "sinew", count: 2 },
      { itemId: "feathers", count: 4 },
      { itemId: "fletching_kit", count: 1 },
    ],
    [
      {
        id: "basement_fletcher_bowyer",
        name: "Bowyer",
        description: "Makes powerful bows and clean arrows.",
        signature: {
          id: "bowyer_true_draw",
          name: "True Draw",
          description: "Projectile Crafting checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "projectile_crafting" },
        },
      },
      {
        id: "basement_fletcher_slinger",
        name: "Slinger",
        description: "Makes slings and clever ammunition.",
        signature: {
          id: "slinger_sure_release",
          name: "Sure Release",
          description: "Projectile Crafting checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "projectile_crafting" },
        },
      },
    ],
  ),
  street_musician: calling(
    "street_musician",
    "Street Musician",
    "A performer who reads a crowd quickly and turns a few coins into an audience.",
    ["performance"],
    ["musicality", "charisma", "looks"],
    [{ itemId: "lucky_coin", count: 1 }],
    [
      {
        id: "street_musician_busker",
        name: "Busker",
        description: "Earns a living and gathers news from a crowd.",
        signature: {
          id: "busker_gather_crowd",
          name: "Gather a Crowd",
          description: "Performance checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "performance" },
        },
      },
      {
        id: "street_musician_battle_bard",
        name: "Battle-Bard",
        description: "Turns performance into courage and distraction in a fight.",
        signature: {
          id: "battle_bard_war_song",
          name: "War Song",
          description: "Performance checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "performance" },
        },
      },
    ],
  ),
  scholar: calling(
    "scholar",
    "Scholar",
    "A reader of old notes and careful observer who pieces the Under together before stepping in.",
    ["lore"],
    ["intelligence", "wisdom"],
    [{ itemId: "candle", count: 1 }],
    [
      {
        id: "scholar_naturalist",
        name: "Naturalist",
        description: "Studies creatures, plants, and the habits of the Under.",
        signature: {
          id: "naturalist_field_notes",
          name: "Field Notes",
          description: "Lore checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "lore" },
        },
      },
      {
        id: "scholar_theorist",
        name: "Theorist",
        description: "Tests ideas and draws conclusions from fragments.",
        signature: {
          id: "theorist_deep_reading",
          name: "Deep Reading",
          description: "Lore checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "lore" },
        },
      },
    ],
  ),
  athlete: calling(
    "athlete",
    "Athlete",
    "A runner and climber who trusts a strong body and a quick line of retreat.",
    ["athletics"],
    ["strength", "agility", "speed"],
    [{ itemId: "field_ration", count: 1 }],
    [
      {
        id: "athlete_brawler",
        name: "Brawler",
        description: "Wins close fights with strength and stamina.",
        signature: {
          id: "brawler_close_quarters",
          name: "Close Quarters",
          description: "Athletics checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "athletics" },
        },
      },
      {
        id: "athlete_runner",
        name: "Runner",
        description: "Outruns trouble and crosses rough ground with ease.",
        signature: {
          id: "runner_second_wind",
          name: "Second Wind",
          description: "Athletics checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "athletics" },
        },
      },
    ],
  ),
  scrounger: calling(
    "scrounger",
    "Scrounger",
    "A quiet hand with a sharp eye for loose doors, loose change, and loose tongues.",
    ["stealth"],
    ["agility", "luck", "charisma"],
    [
      { itemId: "pocket_knife", count: 1 },
      { itemId: "scrap_metal", count: 1 },
    ],
    [
      {
        id: "scrounger_cutpurse",
        name: "Cutpurse",
        description: "Takes what is loose and leaves no sign.",
        signature: {
          id: "cutpurse_light_fingers",
          name: "Light Fingers",
          description: "Stealth checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "stealth" },
        },
      },
      {
        id: "scrounger_trader",
        name: "Trader",
        description: "Finds a price that works for both sides.",
        signature: {
          id: "trader_good_deal",
          name: "Good Deal",
          description: "Persuasion checks gain a signature edge.",
          effect: { type: "skillCheck", skill: "persuasion" },
        },
      },
    ],
  ),
};

export function getCallingInfo(id: string): CallingInfo | undefined {
  return Object.hasOwn(CALLINGS, id) ? (CALLINGS as Record<string, CallingInfo>)[id] : undefined;
}

export function validateCallings(callings: Record<string, CallingInfo> = CALLINGS): string[] {
  const errors: string[] = [];
  const seenSpecializations = new Set<string>();
  const skillIds = new Set<string>();

  for (const id of Object.keys(SKILLS)) {
    skillIds.add(id);
  }

  for (const id of CALLING_IDS) {
    const info = callings[id];

    if (!info) {
      errors.push(`missing calling ${id}`);
      continue;
    }

    if (info.id !== id) {
      errors.push(`calling ${id} has the wrong id`);
    }

    if (info.favoredSkills.length === 0 || info.favoredAbilities.length === 0) {
      errors.push(`calling ${id} must favor at least one skill and ability`);
    }

    if (new Set(info.favoredSkills).size !== info.favoredSkills.length) {
      errors.push(`calling ${id} repeats a favored skill`);
    }

    if (new Set(info.favoredAbilities).size !== info.favoredAbilities.length) {
      errors.push(`calling ${id} repeats a favored ability`);
    }

    for (const skill of info.favoredSkills) {
      if (!skillIds.has(skill)) {
        errors.push(`calling ${id} favors unknown skill ${skill}`);
      }
    }

    for (const ability of info.favoredAbilities) {
      if (!(ability in ABILITY_INFO)) {
        errors.push(`calling ${id} favors unknown ability ${ability}`);
      }
    }

    for (const item of info.startingItems) {
      if (!getItemDefinition(item.itemId) || item.count < 1) {
        errors.push(`calling ${id} has an invalid starting item ${item.itemId}`);
      }
    }

    if (info.specializations.length !== 2) {
      errors.push(`calling ${id} must have two specializations`);
    }

    for (const specialization of info.specializations) {
      if (seenSpecializations.has(specialization.id)) {
        errors.push(`duplicate specialization id ${specialization.id}`);
      }
      seenSpecializations.add(specialization.id);

      if (specialization.signature) {
        const signature = specialization.signature;

        if (!skillIds.has(signature.effect.skill)) {
          errors.push(`specialization ${specialization.id} has an unknown signature skill`);
        }
      }
    }
  }

  return errors;
}
