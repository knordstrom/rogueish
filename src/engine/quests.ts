import { questXp } from "../content/advancement";
import type { QuestDefinition, QuestObjective, SideQuestTemplate } from "../content/quests";
import { MAIN_QUESTS, SIDE_QUEST_TEMPLATES } from "../content/quests";
import { getItemDefinition } from "../content/items";
import type { ItemTag } from "../content/items";
import { getNpcTemplate } from "../content/npcs";
import type { NpcId } from "../content/npcs";
import type { SkillId } from "../content/skills";
import type { SpecialSite } from "./cave";
import type { GameState } from "./game";
import { appendLog, gainExperience } from "./character";
import { addStack, removeItemCount } from "./items";
import type { ItemStack } from "./items";
import { Rng, deriveSeed } from "./rng";
import type { Tile } from "./tiles";

export type QuestStatus = "available" | "active" | "deliverable" | "completed" | "locked";

export interface QuestProgress {
  progress: Record<string, number>;
}

export interface QuestLog {
  accepted: Record<string, QuestProgress>;
  completed: string[];
  tracked: string | null;
}

export type QuestEvent =
  | {
      type: "visit";
      areaId?: string;
      site?: SpecialSite;
      tile?: Tile;
      count?: number;
    }
  | { type: "talk"; npcId: string; count?: number }
  | { type: "collect"; itemId: string; count?: number }
  | { type: "kill"; species?: string; count?: number }
  | { type: "deliver"; npcId: string; itemId: string; questId?: string; count?: number }
  | { type: "skill"; skillId: SkillId; count?: number }
  | {
      type: "craft";
      skillId: SkillId;
      recipeId?: string;
      site?: SpecialSite;
      itemTags?: readonly ItemTag[];
      count?: number;
    };

const ROLE_LABELS: Record<string, string> = {
  neighbor: "the neighbor",
  vendor: "the shopkeeper",
  scout: "the scout",
  warden: "the Hollow Warden",
};

function roleLabel(npcId: NpcId): string {
  return ROLE_LABELS[getNpcTemplate(npcId)?.role ?? ""] ?? "the townsperson";
}

function itemLabel(itemId: string): string {
  return getItemDefinition(itemId)?.name ?? itemId;
}

function buildSideQuest(template: SideQuestTemplate, seed: number): QuestDefinition {
  const rng = new Rng(deriveSeed(seed >>> 0, `side-quest:${template.id}`));
  let objective: QuestObjective;

  if (template.objectiveType === "deliver" && template.itemPool && template.deliverNpcId) {
    const itemId = template.itemPool[rng.nextInt(template.itemPool.length)]!;
    objective = {
      id: "deliver",
      text: `Bring ${template.count}× ${itemLabel(itemId)} to ${roleLabel(template.deliverNpcId)}`,
      type: "deliver",
      count: template.count,
      npcId: template.deliverNpcId,
      itemId,
    };
  } else if (template.objectiveType === "kill") {
    objective = {
      id: "hunt",
      text: "Defeat a creature in the Under",
      type: "kill",
      count: template.count,
    };
  } else if (template.objectiveType === "visit" && template.site) {
    objective = {
      id: "visit",
      text:
        template.site === "settlement"
          ? "Reach Emberfall in the Under"
          : `Reach the ${template.site}`,
      type: "visit",
      count: template.count,
      site: template.site,
    };
  } else {
    throw new Error(`Side quest template ${template.id} has no supported objective`);
  }

  return {
    id: template.id,
    name: template.name,
    summary: template.summary,
    hint: template.hint,
    giverNpcId: template.giverNpcId,
    prerequisites: [...template.prerequisites],
    objectives: [objective],
    reward: {
      xpBand: template.xpBand,
      itemId: template.rewardItemId,
      itemCount: template.rewardItemCount,
      coins: template.coins,
    },
  };
}

export function questCatalog(seed: number): Record<string, QuestDefinition> {
  const catalog: Record<string, QuestDefinition> = { ...MAIN_QUESTS };

  for (const template of Object.values(SIDE_QUEST_TEMPLATES)) {
    catalog[template.id] = buildSideQuest(template, seed);
  }

  return catalog;
}

export function getQuestDefinition(seed: number, id: string): QuestDefinition | undefined {
  const catalog = questCatalog(seed);
  return Object.hasOwn(catalog, id) ? catalog[id] : undefined;
}

export function createQuestLog(seed: number): QuestLog {
  const log: QuestLog = { accepted: {}, completed: [], tracked: null };
  const catalog = questCatalog(seed);

  for (const definition of Object.values(catalog)) {
    if (definition.autoStart && definition.prerequisites.length === 0) {
      log.accepted[definition.id] = {
        progress: Object.fromEntries(definition.objectives.map((objective) => [objective.id, 0])),
      };
      log.tracked ??= definition.id;
    }
  }

  return log;
}

export function progressFor(log: QuestLog, questId: string, objectiveId: string): number {
  return log.accepted[questId]?.progress[objectiveId] ?? 0;
}

export function inventoryCount(inventory: readonly ItemStack[], itemId: string): number {
  return inventory.reduce((sum, stack) => sum + (stack.id === itemId ? stack.count : 0), 0);
}

function questDeliverableFor(
  state: Pick<GameState, "quests" | "inventory" | "seed">,
  definition: QuestDefinition,
): boolean {
  if (state.quests.completed.includes(definition.id)) {
    return false;
  }

  const active = state.quests.accepted[definition.id];

  if (!active) {
    return false;
  }

  return definition.objectives.some((objective) => {
    if (objective.type !== "deliver" || !objective.itemId) {
      return false;
    }

    const remaining = objective.count - (active.progress[objective.id] ?? 0);
    return remaining > 0 && inventoryCount(state.inventory, objective.itemId) >= remaining;
  });
}

function visitAlreadySeen(
  state: Pick<GameState, "visited" | "cavePlan" | "currentArea" | "areas" | "player">,
  objective: QuestObjective,
): boolean {
  if (objective.areaId) {
    return state.visited.includes(objective.areaId);
  }

  if (objective.site) {
    return state.visited.some((areaId) => state.cavePlan.levels[areaId]?.site === objective.site);
  }

  if (objective.tile) {
    const area = state.areas[state.currentArea];
    const index = state.player.y * (area?.map.width ?? 0) + state.player.x;

    return area?.map.tiles[index] === objective.tile;
  }

  return false;
}

export function questStatus(
  state: Pick<
    GameState,
    "quests" | "inventory" | "seed" | "visited" | "cavePlan" | "currentArea" | "areas" | "player"
  >,
  questId: string,
): QuestStatus {
  const definition = getQuestDefinition(state.seed, questId);

  if (!definition) {
    return "locked";
  }

  if (state.quests.completed.includes(questId)) {
    return "completed";
  }

  if (state.quests.accepted[questId]) {
    return questDeliverableFor(state, definition) ? "deliverable" : "active";
  }

  return definition.prerequisites.every((prerequisite) =>
    state.quests.completed.includes(prerequisite),
  )
    ? "available"
    : "locked";
}

function syncSeenObjectives(
  state: GameState,
  definition: QuestDefinition,
  progress: Record<string, number>,
): Record<string, number> {
  const next = { ...progress };

  for (const objective of definition.objectives) {
    if (objective.type === "collect" && objective.itemId) {
      next[objective.id] = Math.min(
        objective.count,
        Math.max(next[objective.id] ?? 0, inventoryCount(state.inventory, objective.itemId)),
      );
    }

    if (
      objective.type === "visit" &&
      (!objective.requiresItemId ||
        inventoryCount(state.inventory, objective.requiresItemId) > 0) &&
      visitAlreadySeen(state, objective)
    ) {
      next[objective.id] = objective.count;
    }
  }

  return next;
}

export function trackQuest(state: GameState, questId: string): GameState {
  if (!state.quests.accepted[questId] || state.quests.tracked === questId) {
    return state;
  }

  return {
    ...state,
    quests: { ...state.quests, tracked: questId },
  };
}

export function acceptQuest(state: GameState, questId: string): GameState {
  const definition = getQuestDefinition(state.seed, questId);

  if (!definition || questStatus(state, questId) !== "available") {
    return state;
  }

  const progress = syncSeenObjectives(
    state,
    definition,
    Object.fromEntries(definition.objectives.map((objective) => [objective.id, 0])),
  );
  let next: GameState = {
    ...state,
    quests: {
      ...state.quests,
      accepted: {
        ...state.quests.accepted,
        [questId]: { progress },
      },
      tracked: state.quests.tracked ?? questId,
    },
    log: appendLog(state.log, {
      turn: state.turns,
      message: `Quest started: ${definition.name}.`,
      tone: "reward",
    }),
  };

  if (
    definition.objectives.every((objective) => (progress[objective.id] ?? 0) >= objective.count)
  ) {
    next = completeQuest(next, questId);
  }

  return next;
}

export function completeQuest(state: GameState, questId: string): GameState {
  if (state.quests.completed.includes(questId) || !state.quests.accepted[questId]) {
    return state;
  }

  const definition = getQuestDefinition(state.seed, questId);

  if (!definition) {
    return state;
  }

  const xp = questXp(definition.reward.xpBand);
  const rewardItem = getItemDefinition(definition.reward.itemId);
  const gained = gainExperience(state.character, xp);
  let next: GameState = {
    ...state,
    character: gained.character,
    coins: state.coins + definition.reward.coins,
    inventory: addStack(state.inventory, {
      id: definition.reward.itemId,
      count: definition.reward.itemCount,
      quality: "plain",
    }),
    quests: {
      ...state.quests,
      accepted: Object.fromEntries(
        Object.entries(state.quests.accepted).filter(([id]) => id !== questId),
      ),
      completed: [...state.quests.completed, questId],
      tracked:
        state.quests.tracked === questId
          ? (Object.keys(state.quests.accepted).find((id) => id !== questId) ?? null)
          : state.quests.tracked,
    },
  };

  next = {
    ...next,
    quests: {
      ...next.quests,
      tracked:
        next.quests.tracked ??
        Object.keys(next.quests.accepted).find((id) => id !== questId) ??
        null,
    },
  };

  if (definition.completionEffect === "activatePortal") {
    next = { ...next, portalActive: true };
  }

  if (definition.act !== undefined && definition.act > next.act) {
    next = { ...next, act: definition.act };
  }

  const messages = [
    `Quest complete: ${definition.name}.`,
    `You gain ${xp} XP.`,
    `You receive ${definition.reward.itemCount}× ${rewardItem?.name ?? definition.reward.itemId}.`,
    `You gain ${definition.reward.coins} coins.`,
  ];

  if (definition.completionEffect === "activatePortal") {
    messages.push("The ring in the yard hums to life.");
  }

  if (definition.completionText) {
    messages.push(definition.completionText);
  }

  if (definition.act !== undefined && definition.act > state.act) {
    messages.push(`Act ${definition.act} begins.`);
  }

  for (const message of messages) {
    next = {
      ...next,
      log: appendLog(next.log, { turn: next.turns, message, tone: "reward" }),
    };
  }

  for (const message of gained.messages) {
    next = {
      ...next,
      log: appendLog(next.log, { turn: next.turns, message, tone: "reward" }),
    };
  }

  next = startAutoQuests(next);

  return next;
}

export function startAutoQuests(state: GameState): GameState {
  let next = state;
  let progressed = true;

  while (progressed) {
    progressed = false;
    const catalog = questCatalog(next.seed);

    for (const definition of Object.values(catalog)) {
      if (!definition.autoStart || questStatus(next, definition.id) !== "available") {
        continue;
      }

      const accepted = acceptQuest(next, definition.id);

      if (accepted !== next) {
        next = accepted;
        progressed = true;
      }
    }
  }

  return next;
}

function objectiveMatches(objective: QuestObjective, event: QuestEvent): boolean {
  if (objective.type !== event.type) {
    return false;
  }

  switch (objective.type) {
    case "visit": {
      const visit = event as Extract<QuestEvent, { type: "visit" }>;

      if (objective.areaId && objective.areaId !== visit.areaId) {
        return false;
      }

      if (objective.site && objective.site !== visit.site) {
        return false;
      }

      if (objective.tile && objective.tile !== visit.tile) {
        return false;
      }

      return Boolean(objective.areaId || objective.site || objective.tile);
    }
    case "talk":
      return objective.npcId === (event as Extract<QuestEvent, { type: "talk" }>).npcId;
    case "collect":
      return objective.itemId === (event as Extract<QuestEvent, { type: "collect" }>).itemId;
    case "kill": {
      const kill = event as Extract<QuestEvent, { type: "kill" }>;
      return !objective.species || !kill.species || objective.species === kill.species;
    }
    case "deliver": {
      const deliver = event as Extract<QuestEvent, { type: "deliver" }>;
      return objective.npcId === deliver.npcId && objective.itemId === deliver.itemId;
    }
    case "skill": {
      const skill = event as Extract<QuestEvent, { type: "skill" }>;
      return objective.skillId === skill.skillId;
    }
    case "craft": {
      const craft = event as Extract<QuestEvent, { type: "craft" }>;
      return (
        objective.skillId === craft.skillId &&
        (!objective.recipeId || objective.recipeId === craft.recipeId) &&
        (!objective.site || objective.site === craft.site) &&
        (!objective.itemTag || (craft.itemTags ?? []).includes(objective.itemTag))
      );
    }
  }
}

export function advanceQuests(state: GameState, event: QuestEvent): GameState {
  const definitions = questCatalog(state.seed);
  let next = state;

  for (const questId of Object.keys(state.quests.accepted)) {
    if (event.type === "deliver" && event.questId && event.questId !== questId) {
      continue;
    }

    const definition = definitions[questId];
    const active = next.quests.accepted[questId];

    if (!definition || !active) {
      continue;
    }

    let progress = active.progress;
    let changed = false;

    for (const objective of definition.objectives) {
      const current = progress[objective.id] ?? 0;

      if (
        current >= objective.count ||
        !objectiveMatches(objective, event) ||
        (objective.requiresItemId &&
          inventoryCount(state.inventory, objective.requiresItemId) === 0)
      ) {
        continue;
      }

      progress = {
        ...progress,
        [objective.id]: Math.min(objective.count, current + (event.count ?? 1)),
      };
      changed = true;
    }

    if (!changed) {
      continue;
    }

    next = {
      ...next,
      quests: {
        ...next.quests,
        accepted: {
          ...next.quests.accepted,
          [questId]: { progress },
        },
      },
    };

    if (
      definition.objectives.every((objective) => (progress[objective.id] ?? 0) >= objective.count)
    ) {
      next = completeQuest(next, questId);
    }
  }

  return next;
}

function deliverObjective(
  state: GameState,
  questId: string,
  npcId: string,
): { state: GameState; delivered: number } {
  const definition = getQuestDefinition(state.seed, questId);
  const active = state.quests.accepted[questId];

  if (!definition || !active) {
    return { state, delivered: 0 };
  }

  for (const objective of definition.objectives) {
    if (objective.type !== "deliver" || objective.npcId !== npcId || !objective.itemId) {
      continue;
    }

    const current = active.progress[objective.id] ?? 0;
    const remaining = objective.count - current;

    if (remaining <= 0 || inventoryCount(state.inventory, objective.itemId) < remaining) {
      continue;
    }

    const inventory = removeItemCount(state.inventory, objective.itemId, remaining);

    return {
      state: advanceQuests(
        { ...state, inventory },
        {
          type: "deliver",
          npcId,
          itemId: objective.itemId,
          questId,
          count: remaining,
        },
      ),
      delivered: remaining,
    };
  }

  return { state, delivered: 0 };
}

export function deliverQuestItems(state: GameState, questId: string, npcId: string): GameState {
  return deliverObjective(state, questId, npcId).state;
}

export function questMarkerForNpc(
  state: Pick<
    GameState,
    "seed" | "quests" | "inventory" | "visited" | "cavePlan" | "currentArea" | "areas" | "player"
  >,
  npcId: string,
): "available" | "turnin" | null {
  const catalog = questCatalog(state.seed);
  let available = false;
  let turnin = false;

  for (const definition of Object.values(catalog)) {
    const status = questStatus(state, definition.id);

    if (status === "available" && definition.giverNpcId === npcId) {
      available = true;
    }

    if (status === "active") {
      const active = state.quests.accepted[definition.id];

      if (
        active &&
        definition.objectives.some(
          (objective) =>
            objective.type === "talk" &&
            objective.npcId === npcId &&
            (active.progress[objective.id] ?? 0) < objective.count,
        )
      ) {
        turnin = true;
      }
    }

    if (status === "deliverable") {
      const active = state.quests.accepted[definition.id];

      if (
        active &&
        definition.objectives.some(
          (objective) =>
            objective.type === "deliver" &&
            objective.npcId === npcId &&
            (active.progress[objective.id] ?? 0) < objective.count,
        )
      ) {
        turnin = true;
      }
    }
  }

  return turnin ? "turnin" : available ? "available" : null;
}
