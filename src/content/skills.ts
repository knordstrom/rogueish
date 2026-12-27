export const SKILL_IDS = [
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
] as const;

export type SkillId = (typeof SKILL_IDS)[number];

export type SkillCategory = "crafting" | "combat" | "field";

export interface SkillNode {
  id: string;
  skill: SkillId;
  tier: number;
  name: string;
  description: string;
  prerequisites: string[];
  effect: "skillCheck";
  recipes?: string[];
}

export interface SkillInfo {
  id: SkillId;
  name: string;
  category: SkillCategory;
  hint: string;
  tree: SkillNode[];
  exclusiveTiers: number[];
}

const NODE_TITLES: ReadonlyArray<readonly [string, string]> = [
  ["Basics", "Drills"],
  ["Method", "Instinct"],
  ["Dedication", "Improvisation"],
  ["Mastery", "Fluency"],
  ["Signature", "Innovation"],
];

const ACTION_NODE_TITLES: Partial<Record<SkillId, ReadonlyArray<readonly [string, string]>>> = {
  melee: [
    ["Footwork", "Grip"],
    ["Flurry", "Counter"],
    ["Duelist's Poise", "Dirty Fighting"],
    ["Steel Mastery", "Battle Rhythm"],
    ["Thousand Cuts", "Unbroken Chain"],
  ],
  ranged: [
    ["Steady Hand", "Wind Reading"],
    ["Ammunition Sense", "Quick Draw"],
    ["Deadeye", "Trick Shot"],
    ["Long Shot", "Ricochet"],
    ["Perfect Aim", "Storm of Stones"],
  ],
  defense: [
    ["Guard Stance", "Bracing"],
    ["Parry", "Roll With It"],
    ["Shield Wall", "Second Wind"],
    ["Immovable", "Deflection"],
    ["Bulwark", "Last Stand"],
  ],
  athletics: [
    ["Strong Back", "Split Step"],
    ["Spring", "Grip"],
    ["Heavy Lift", "Vault"],
    ["Endurance", "Sprint"],
    ["Titan's Grip", "Unstoppable"],
  ],
  stealth: [
    ["Soft Step", "Shadow"],
    ["Crouch", "Misdirection"],
    ["Silent Passage", "Vanishing"],
    ["Ghost Step", "Ambush"],
    ["Umbral", "No Trace"],
  ],
  lore: [
    ["Keen Eye", "Notes"],
    ["Cross-Reference", "Recall"],
    ["Archivist", "Intuition"],
    ["Deep Reading", "Synthesis"],
    ["Master Scholar", "Epiphany"],
  ],
  cooking: [
    ["Campfire", "Skillet"],
    ["Simmering", "Preserving"],
    ["Hearth", "Trail"],
    ["Feast", "Provision"],
    ["Grandmother's Table", "Signature"],
  ],
  weaponsmithing: [
    ["Hammer", "Tongs"],
    ["Tempering", "Banding"],
    ["Blade", "Weight"],
    ["Rune", "Balance"],
    ["Masterwork", "Signature"],
  ],
  alchemy: [
    ["Tinctures", "Decoctions"],
    ["Distillation", "Warding"],
    ["Essences", "Remedies"],
    ["Grand Reagents", "Preservation"],
    ["Current Work", "Signature"],
  ],
  projectile_crafting: [
    ["Fletching", "Stringing"],
    ["Loose Staves", "Weighted Bolts"],
    ["Bows", "Crossbows"],
    ["Fine Yew", "Counterweight"],
    ["Masterwork", "Signature"],
  ],
  electronics: [
    ["Scrapwork", "Current"],
    ["Power Cells", "Signals"],
    ["Devices", "Mechanisms"],
    ["Arc Arms", "Resonance"],
    ["Resonant Works", "Signature"],
  ],
  enchanting: [
    ["Runes", "Charms"],
    ["Wards", "Wands"],
    ["Bags", "Boundaries"],
    ["Greater Works", "Sigils"],
    ["Resonant Art", "Signature"],
  ],
};

function makeTree(
  skill: SkillId,
  name: string,
  titles: ReadonlyArray<readonly [string, string]> = NODE_TITLES,
  recipesByTier: Readonly<Record<number, readonly string[]>> = {},
): SkillNode[] {
  const nodes: SkillNode[] = [];

  for (let tier = 1; tier <= titles.length; tier += 1) {
    const nodeTitles = titles[tier - 1]!;

    for (let branch = 0; branch < 2; branch += 1) {
      const suffix = branch === 0 ? "a" : "b";
      const previous = tier === 1 ? null : `${skill}-t${tier - 1}${suffix}`;
      nodes.push({
        id: `${skill}-t${tier}${suffix}`,
        skill,
        tier,
        name: `${name}: ${nodeTitles[branch]}`,
        description: `A practiced approach to ${name.toLowerCase()} that sharpens its checks.`,
        prerequisites: previous === null ? [] : [previous],
        effect: "skillCheck",
        ...(recipesByTier[tier] ? { recipes: [...recipesByTier[tier]!] } : {}),
      });
    }
  }

  return nodes;
}

function skill(
  id: SkillId,
  name: string,
  category: SkillCategory,
  hint: string,
  nodeTitles?: ReadonlyArray<readonly [string, string]>,
  recipesByTier?: Readonly<Record<number, readonly string[]>>,
): SkillInfo {
  return {
    id,
    name,
    category,
    hint,
    tree: makeTree(id, name, nodeTitles ?? ACTION_NODE_TITLES[id] ?? NODE_TITLES, recipesByTier),
    exclusiveTiers: [3, 5],
  };
}

export const SKILLS: Record<SkillId, SkillInfo> = {
  cooking: skill(
    "cooking",
    "Cooking",
    "crafting",
    "Cook meals at kitchens and campfires. Higher tiers unlock new recipes.",
    undefined,
    {
      2: ["hearth_feast", "herbal_tea"],
      3: ["cave_stew", "smoked_ration"],
      4: ["preserved_feast"],
      5: ["grandmothers_pie"],
    },
  ),
  alchemy: skill(
    "alchemy",
    "Alchemy",
    "crafting",
    "Brew tonics and essences at alchemy benches. Higher tiers unlock new recipes.",
    undefined,
    {
      2: ["stabilized_essence", "warding_tonic"],
      3: ["clearwater_tonic"],
      4: ["greater_healing_tonic", "greater_warding_tonic"],
      5: ["current_elixir"],
    },
  ),
  electronics: skill(
    "electronics",
    "Electronics",
    "crafting",
    "Build lights, sensors, shock weapons, and power cells at a powered workbench.",
    undefined,
    {
      2: ["spark_core", "shock_baton"],
      3: ["motion_sensor", "powered_crank", "field_repair_kit"],
      4: ["arc_maul"],
      5: ["resonant_core"],
    },
  ),
  enchanting: skill(
    "enchanting",
    "Enchanting",
    "crafting",
    "Make charms, wands, wards, and bags at an enchanting bench or a cave ley site.",
    undefined,
    {
      2: ["rune_ward", "healing_wand"],
      3: ["trail_bag", "greater_ward"],
      4: ["rune_wand"],
      5: ["resonant_sigil"],
    },
  ),
  weaponsmithing: skill(
    "weaponsmithing",
    "Weaponsmithing",
    "crafting",
    "Forge weapons at garages and forges. Higher tiers unlock new recipes.",
    undefined,
    {
      2: ["tempered_ingot", "iron_sword"],
      3: ["banded_club", "copper_maul"],
      4: ["rune_blade"],
      5: ["master_maul"],
    },
  ),
  projectile_crafting: skill(
    "projectile_crafting",
    "Projectile Crafting",
    "crafting",
    "Fletch bows, crossbows, slings, and ammunition at fletching benches. Higher tiers unlock new recipes.",
    undefined,
    {
      2: ["sling", "wooden_bolts", "taut_bowstring"],
      3: ["crossbow", "broadhead_arrows"],
      4: ["recurve_bow"],
      5: ["master_arbalest"],
    },
  ),
  melee: skill("melee", "Melee", "combat", "Land or attempt melee attacks in real fights."),
  ranged: skill("ranged", "Ranged", "combat", "Throw, sling, and fire ranged weapons in fights."),
  defense: skill("defense", "Defense", "combat", "Face monster attacks in real fights."),
  athletics: skill(
    "athletics",
    "Athletics",
    "field",
    "Lift, force, climb, vault, sprint, or carry over capacity.",
  ),
  stealth: skill("stealth", "Stealth", "field", "Take Sneak actions while creatures could notice."),
  lore: skill("lore", "Lore", "field", "Study desks, books, and notes."),
  persuasion: skill("persuasion", "Persuasion", "field", "Dialogue and trade arrive in I9."),
  performance: skill("performance", "Performance", "field", "Playing and singing arrive in I9."),
  survival: skill("survival", "Survival", "field", "Foraging and wilderness travel arrive in I10."),
};

export function getSkillInfo(id: string): SkillInfo | undefined {
  return Object.hasOwn(SKILLS, id) ? (SKILLS as Record<string, SkillInfo>)[id] : undefined;
}

export function getSkillNode(id: string): SkillNode | undefined {
  for (const info of Object.values(SKILLS)) {
    const found = info.tree.find((node) => node.id === id);

    if (found) {
      return found;
    }
  }

  return undefined;
}

export function validateSkillTrees(skills: Record<string, SkillInfo> = SKILLS): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const info of Object.values(skills)) {
    const tierCount = info.tree.length / 2;

    if (info.tree.length !== 10 || tierCount !== 5) {
      errors.push(`${info.id} must have five tiers of two nodes`);
    }

    for (let tier = 1; tier <= 5; tier += 1) {
      const nodes = info.tree.filter((node) => node.tier === tier);

      if (nodes.length !== 2) {
        errors.push(`${info.id} tier ${tier} must have exactly two nodes`);
      }
    }

    for (const node of info.tree) {
      if (seen.has(node.id)) {
        errors.push(`duplicate skill node id ${node.id}`);
      }
      seen.add(node.id);

      if (node.skill !== info.id) {
        errors.push(`${node.id} belongs to the wrong skill`);
      }

      if (node.tier < 1 || node.tier > 5) {
        errors.push(`${node.id} has an invalid tier`);
      }

      if (node.tier > 1 && node.prerequisites.length === 0) {
        errors.push(`${node.id} needs a prerequisite`);
      }

      for (const prerequisite of node.prerequisites) {
        const source = info.tree.find((candidate) => candidate.id === prerequisite);

        if (!source) {
          errors.push(`${node.id} references missing prerequisite ${prerequisite}`);
        } else if (source.tier >= node.tier) {
          errors.push(`${node.id} must follow a lower-tier prerequisite`);
        }
      }

      if (node.tier < 5) {
        const hasSuccessor = info.tree.some(
          (candidate) =>
            candidate.tier === node.tier + 1 && candidate.prerequisites.includes(node.id),
        );

        if (!hasSuccessor) {
          errors.push(`${node.id} is a dead end`);
        }
      }
    }

    const visited = new Set<string>();
    const visit = (nodeId: string, trail: Set<string>): void => {
      if (visited.has(nodeId)) {
        return;
      }
      if (trail.has(nodeId)) {
        errors.push(`${nodeId} is part of a prerequisite cycle`);
        return;
      }

      const node = info.tree.find((candidate) => candidate.id === nodeId);

      if (!node) {
        return;
      }

      const nextTrail = new Set(trail);
      nextTrail.add(nodeId);

      for (const prerequisite of node.prerequisites) {
        visit(prerequisite, nextTrail);
      }

      visited.add(nodeId);
    };

    for (const node of info.tree) {
      visit(node.id, new Set());
    }

    const reachable = new Set<string>();
    const roots = info.tree.filter((node) => node.prerequisites.length === 0);
    const queue = roots.map((node) => node.id);
    for (const root of queue) {
      reachable.add(root);
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const child of info.tree) {
        if (child.prerequisites.includes(current) && !reachable.has(child.id)) {
          reachable.add(child.id);
          queue.push(child.id);
        }
      }
    }

    for (const node of info.tree) {
      if (!reachable.has(node.id)) {
        errors.push(`${node.id} is unreachable`);
      }
    }

    if (info.exclusiveTiers.length === 0) {
      errors.push(`${info.id} has no exclusive tier`);
    }
  }

  return errors;
}
