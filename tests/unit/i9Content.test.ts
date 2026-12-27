import { describe, expect, it } from "vitest";
import { ABILITY_INFO } from "../../src/content/abilities";
import { DIALOGUE_TREES, getDialogueTree } from "../../src/content/dialogue";
import { getItemDefinition } from "../../src/content/items";
import { getNpcTemplate, NPC_IDS, NPC_TEMPLATES } from "../../src/content/npcs";
import { MAIN_QUESTS, SIDE_QUEST_TEMPLATES } from "../../src/content/quests";
import { getQuestDefinition, questCatalog } from "../../src/engine/quests";
import { getVendorDefinition, VENDORS } from "../../src/content/vendors";
import { SKILLS } from "../../src/content/skills";

describe("I9 content validation", () => {
  it("treats prototype keys as unknown content ids", () => {
    expect(getNpcTemplate("constructor")).toBeUndefined();
    expect(getVendorDefinition("toString")).toBeUndefined();
    expect(getDialogueTree("constructor")).toBeUndefined();
    expect(getItemDefinition("toString")).toBeUndefined();
    expect(getQuestDefinition(12345, "constructor")).toBeUndefined();
  });

  it("keeps NPC, dialogue, quest, and vendor references internally consistent", () => {
    const questIds = new Set([
      "ring_in_the_yard",
      "first_crossing",
      "side_fetch",
      "side_deliver",
      "side_hunt",
      "side_visit",
      "the_unmaking",
      "face_the_warden",
    ]);

    for (const id of NPC_IDS) {
      const template = NPC_TEMPLATES[id];
      expect(getNpcTemplate(id)).toBe(template);
      expect(template.names.length).toBeGreaterThan(0);
      expect(template.glyph.length).toBe(1);
      expect(template.dialogueId.length).toBeGreaterThan(0);
      expect(getDialogueTree(template.dialogueId)).toBeDefined();

      if (template.vendorId) {
        expect(getVendorDefinition(template.vendorId)).toBeDefined();
      }
    }

    for (const [npcId, template] of Object.entries(NPC_TEMPLATES)) {
      expect(template.dialogueId).toBe(npcId);
    }

    for (const [treeId, tree] of Object.entries(DIALOGUE_TREES)) {
      expect(tree.start in tree.nodes).toBe(true);

      for (const node of Object.values(tree.nodes)) {
        for (const choice of node.choices) {
          if (choice.next) {
            expect(choice.next in tree.nodes).toBe(true);
          }

          if (choice.check) {
            expect(choice.check.ability in ABILITY_INFO).toBe(true);
            expect(choice.check.successNext in tree.nodes).toBe(true);
            expect(choice.check.failureNext in tree.nodes).toBe(true);

            if (choice.check.skill) {
              expect(choice.check.skill in SKILLS).toBe(true);
            }
          }

          for (const condition of choice.conditions ?? []) {
            if (condition.kind === "quest") {
              expect(questIds.has(condition.questId)).toBe(true);
            }

            if (condition.kind === "hasItem") {
              expect(getItemDefinition(condition.itemId)).toBeDefined();
            }
          }

          for (const effect of choice.effects ?? []) {
            if (effect.kind === "acceptQuest" || effect.kind === "deliverQuest") {
              expect(questIds.has(effect.questId)).toBe(true);
            }

            if (effect.kind === "openVendor") {
              expect(getVendorDefinition(effect.vendorId)).toBeDefined();
            }
          }
        }
      }

      expect(treeId).toBeTypeOf("string");
    }

    for (const id of Object.values(VENDORS)) {
      expect(id.name.length).toBeGreaterThan(0);

      for (const entry of id.stock) {
        expect(getItemDefinition(entry.itemId)).toBeDefined();
        expect(entry.stock).toBeGreaterThan(0);
      }

      for (const service of id.services) {
        expect(service.cost).toBeGreaterThan(0);
        expect(service.heal).toBeGreaterThan(0);
      }
    }
  });

  it("has acyclic quest prerequisites and known rewards", () => {
    const catalog = questCatalog(12345);
    const ids = new Set([...Object.keys(MAIN_QUESTS), ...Object.keys(SIDE_QUEST_TEMPLATES)]);

    for (const definition of Object.values(catalog)) {
      expect(getItemDefinition(definition.reward.itemId)).toBeDefined();

      for (const prerequisite of definition.prerequisites) {
        expect(ids.has(prerequisite)).toBe(true);
      }
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();

    const visit = (id: string) => {
      expect(visiting.has(id)).toBe(false);

      if (visited.has(id)) {
        return;
      }

      visiting.add(id);

      for (const prerequisite of catalog[id]?.prerequisites ?? []) {
        visit(prerequisite);
      }

      visiting.delete(id);
      visited.add(id);
    };

    for (const id of Object.keys(catalog)) {
      visit(id);
    }
  });
});
