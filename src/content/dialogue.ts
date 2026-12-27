import type { AbilityId } from "./abilities";
import type { SkillId } from "./skills";
import { ENDING_IDS, FINAL_PART_IDS } from "./endings";
import type { EndingId } from "./endings";

export type DialogueQuestStatus = "available" | "active" | "deliverable" | "completed";

export type DialogueCondition =
  | { kind: "quest"; questId: string; status: DialogueQuestStatus }
  | { kind: "portalActive" }
  | { kind: "hasItem"; itemId: string; count: number }
  | { kind: "flag"; flag: string };

export type DialogueEffect =
  | { kind: "acceptQuest"; questId: string }
  | { kind: "deliverQuest"; questId: string }
  | { kind: "openVendor"; vendorId: string }
  | { kind: "setFlag"; flag: string }
  | { kind: "ending"; ending: EndingId };

export interface DialogueCheck {
  ability: AbilityId;
  skill?: SkillId;
  challenge: "persuade";
  successNext: string;
  failureNext: string;
}

export interface DialogueChoice {
  id: string;
  text: string;
  next?: string | null;
  conditions?: DialogueCondition[];
  effects?: DialogueEffect[];
  check?: DialogueCheck;
}

export interface DialogueNode {
  id: string;
  text: string;
  choices: DialogueChoice[];
}

export interface DialogueTree {
  id: string;
  start: string;
  nodes: Record<string, DialogueNode>;
}

const CHAT_NODES: Record<string, DialogueNode> = {
  chat_good: {
    id: "chat_good",
    text: "They warm to you and share a little more than they meant to.",
    choices: [{ id: "close", text: "Leave.", next: null }],
  },
  chat_awkward: {
    id: "chat_awkward",
    text: "They answer politely, but the conversation never quite catches.",
    choices: [{ id: "close", text: "Leave.", next: null }],
  },
  delivered: {
    id: "delivered",
    text: "They take what you brought and nod their thanks.",
    choices: [{ id: "close", text: "Leave.", next: null }],
  },
};

const CHAT_CHOICE: DialogueChoice = {
  id: "chat",
  text: "Share a little news.",
  check: {
    ability: "charisma",
    skill: "persuasion",
    challenge: "persuade",
    successNext: "chat_good",
    failureNext: "chat_awkward",
  },
};

const LEAVE_CHOICE: DialogueChoice = {
  id: "leave",
  text: "Just passing through.",
  next: null,
};

const FINALE_PART_CONDITIONS: DialogueCondition[] = FINAL_PART_IDS.map((itemId) => ({
  kind: "hasItem",
  itemId,
  count: 1,
}));

export const DIALOGUE_TREES: Record<string, DialogueTree> = {
  town_neighbor: {
    id: "town_neighbor",
    start: "start",
    nodes: {
      start: {
        id: "start",
        text: "The storm left half the fence in the hedge. You look like you have seen stranger things.",
        choices: [
          {
            id: "fetch_offer",
            text: "Do you need a hand?",
            next: "offer_fetch",
            conditions: [{ kind: "quest", questId: "side_fetch", status: "available" }],
          },
          {
            id: "fetch_deliver",
            text: "I brought what you asked for.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_fetch", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_fetch" }],
          },
          {
            id: "fetch_progress",
            text: "About that errand...",
            next: "fetch_progress",
            conditions: [{ kind: "quest", questId: "side_fetch", status: "active" }],
          },
          {
            id: "herbs_offer",
            text: "Need something taken to the shop?",
            next: "offer_herbs",
            conditions: [{ kind: "quest", questId: "side_herbs", status: "available" }],
          },
          {
            id: "herbs_progress",
            text: "About that bundle for the shop...",
            next: "herbs_progress",
            conditions: [{ kind: "quest", questId: "side_herbs", status: "active" }],
          },
          {
            id: "medicine_offer",
            text: "Does the scout need anything?",
            next: "offer_medicine",
            conditions: [{ kind: "quest", questId: "side_medicine", status: "available" }],
          },
          {
            id: "medicine_progress",
            text: "About the medicine for the scout...",
            next: "medicine_progress",
            conditions: [{ kind: "quest", questId: "side_medicine", status: "active" }],
          },
          {
            id: "package_deliver",
            text: "I have the parcel from the shop.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_package", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_package" }],
          },
          {
            id: "package_progress",
            text: "About the parcel from the shop...",
            next: "package_progress",
            conditions: [{ kind: "quest", questId: "side_package", status: "active" }],
          },
          {
            id: "silk_offer",
            text: "Do you need thread for the winter coats?",
            next: "offer_silk",
            conditions: [{ kind: "quest", questId: "side_silk", status: "available" }],
          },
          {
            id: "silk_progress",
            text: "About the silk for the coats...",
            next: "silk_progress",
            conditions: [{ kind: "quest", questId: "side_silk", status: "active" }],
          },
          {
            id: "silk_deliver",
            text: "I have the silk wrap.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_silk", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_silk" }],
          },
          CHAT_CHOICE,
          LEAVE_CHOICE,
        ],
      },
      offer_fetch: {
        id: "offer_fetch",
        text: "I could use a small favor. Bring me a couple of those supplies everyone keeps leaving in their packs.",
        choices: [
          {
            id: "accept_fetch",
            text: "I can do that.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_fetch" }],
          },
          { id: "not_now", text: "Not right now.", next: null },
        ],
      },
      offer_herbs: {
        id: "offer_herbs",
        text: "Take the shop a wild herb, a cave mushroom, or some hardwood. They will settle up with you.",
        choices: [
          {
            id: "accept_herbs",
            text: "I will carry the bundle.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_herbs" }],
          },
          { id: "not_now", text: "Not right now.", next: null },
        ],
      },
      offer_medicine: {
        id: "offer_medicine",
        text: "The scout past the ring has been pushing too hard. Take them a bandage or a cup of herbal tea.",
        choices: [
          {
            id: "accept_medicine",
            text: "I will take it down.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_medicine" }],
          },
          { id: "not_now", text: "Not right now.", next: null },
        ],
      },
      offer_silk: {
        id: "offer_silk",
        text: "Two lengths of nest-silk would mend every winter coat on this street. Bring them here and I will pay for the trouble.",
        choices: [
          {
            id: "accept_silk",
            text: "I will find the silk.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_silk" }],
          },
          { id: "not_now", text: "Not right now.", next: null },
        ],
      },
      accepted: {
        id: "accepted",
        text: "Good. The journal will keep track of what I asked for.",
        choices: [{ id: "close", text: "I will be back.", next: null }],
      },
      fetch_progress: {
        id: "fetch_progress",
        text: "Still need those supplies. No rush; the fence is not going anywhere.",
        choices: [{ id: "close", text: "I will be back.", next: null }],
      },
      herbs_progress: {
        id: "herbs_progress",
        text: "The shopkeeper is still waiting on that bundle.",
        choices: [{ id: "close", text: "I will be back.", next: null }],
      },
      medicine_progress: {
        id: "medicine_progress",
        text: "The scout will be glad of something clean to bind a wound.",
        choices: [{ id: "close", text: "I will be back.", next: null }],
      },
      package_progress: {
        id: "package_progress",
        text: "The parcel from the shop is for me. I can wait a little longer.",
        choices: [{ id: "close", text: "I will be back.", next: null }],
      },
      silk_progress: {
        id: "silk_progress",
        text: "Two lengths of nest-silk would mend the coats. The nest-silk is farther down than the fence.",
        choices: [{ id: "close", text: "I will be back.", next: null }],
      },
      ...CHAT_NODES,
    },
  },
  town_vendor: {
    id: "town_vendor",
    start: "start",
    nodes: {
      start: {
        id: "start",
        text: "What can I get you? Coin first, questions after.",
        choices: [
          {
            id: "shop",
            text: "Show me your wares.",
            next: null,
            effects: [{ kind: "openVendor", vendorId: "town_vendor" }],
          },
          {
            id: "deliver_offer",
            text: "Do you need anything taken through the ring?",
            next: "offer_deliver",
            conditions: [{ kind: "quest", questId: "side_deliver", status: "available" }],
          },
          {
            id: "deliver_progress",
            text: "About those supplies...",
            next: "deliver_progress",
            conditions: [{ kind: "quest", questId: "side_deliver", status: "active" }],
          },
          {
            id: "herbs_deliver",
            text: "Here is the bundle from the neighbor.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_herbs", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_herbs" }],
          },
          {
            id: "package_offer",
            text: "Need a parcel delivered down the street?",
            next: "offer_package",
            conditions: [{ kind: "quest", questId: "side_package", status: "available" }],
          },
          {
            id: "package_progress",
            text: "About the parcel for the neighbor...",
            next: "package_progress",
            conditions: [{ kind: "quest", questId: "side_package", status: "active" }],
          },
          {
            id: "vendor_hunt_offer",
            text: "Is there a bounty on the creatures below?",
            next: "offer_vendor_hunt",
            conditions: [{ kind: "quest", questId: "side_vendor_hunt", status: "available" }],
          },
          {
            id: "vendor_hunt_progress",
            text: "About the bounty...",
            next: "vendor_hunt_progress",
            conditions: [{ kind: "quest", questId: "side_vendor_hunt", status: "active" }],
          },
          {
            id: "resin_offer",
            text: "Need anything sealed before the next storm?",
            next: "offer_resin",
            conditions: [{ kind: "quest", questId: "side_resin", status: "available" }],
          },
          {
            id: "resin_progress",
            text: "About the resin for the roof...",
            next: "resin_progress",
            conditions: [{ kind: "quest", questId: "side_resin", status: "active" }],
          },
          {
            id: "resin_deliver",
            text: "Here is the cave resin.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_resin", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_resin" }],
          },
          {
            id: "salt_deliver",
            text: "Here is the cave salt from the scout.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_salt", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_salt" }],
          },
          CHAT_CHOICE,
          LEAVE_CHOICE,
        ],
      },
      offer_deliver: {
        id: "offer_deliver",
        text: "I have supplies for the scout past the ring. Carry them down and the shop will remember you kindly.",
        choices: [
          {
            id: "accept_deliver",
            text: "I will take them.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_deliver" }],
          },
          { id: "not_now", text: "Not today.", next: null },
        ],
      },
      offer_package: {
        id: "offer_package",
        text: "I have a parcel for the neighbor down the street. It will not carry itself.",
        choices: [
          {
            id: "accept_package",
            text: "I will deliver it.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_package" }],
          },
          { id: "not_now", text: "Not today.", next: null },
        ],
      },
      offer_vendor_hunt: {
        id: "offer_vendor_hunt",
        text: "The route below the ring is getting teeth. Clear two creatures and I will make it worth your while.",
        choices: [
          {
            id: "accept_vendor_hunt",
            text: "I will clear them.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_vendor_hunt" }],
          },
          { id: "not_now", text: "Not today.", next: null },
        ],
      },
      offer_resin: {
        id: "offer_resin",
        text: "I need two lumps of cave resin to seal the roof before the next storm. Bring them here and I will make it worth the climb.",
        choices: [
          {
            id: "accept_resin",
            text: "I will bring the resin.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_resin" }],
          },
          { id: "not_now", text: "Not today.", next: null },
        ],
      },
      accepted: {
        id: "accepted",
        text: "The supplies are for the scout in the first cave. Mind the teeth.",
        choices: [{ id: "close", text: "Understood.", next: null }],
      },
      deliver_progress: {
        id: "deliver_progress",
        text: "The supplies are for the scout in the first cave. I am not going to carry them myself.",
        choices: [{ id: "close", text: "Understood.", next: null }],
      },
      package_progress: {
        id: "package_progress",
        text: "The neighbor is waiting on that parcel. It is not going to walk itself over.",
        choices: [{ id: "close", text: "Understood.", next: null }],
      },
      vendor_hunt_progress: {
        id: "vendor_hunt_progress",
        text: "Two creatures fewer on the route. That is the bargain.",
        choices: [{ id: "close", text: "Understood.", next: null }],
      },
      resin_progress: {
        id: "resin_progress",
        text: "Two lumps of cave resin for the roof. The cave walls sweat it, if you know where to look.",
        choices: [{ id: "close", text: "Understood.", next: null }],
      },
      ...CHAT_NODES,
    },
  },
  cave_scout: {
    id: "cave_scout",
    start: "start",
    nodes: {
      start: {
        id: "start",
        text: "You came through the ring. Good. These tunnels are not safe, and Emberfall is farther down.",
        choices: [
          {
            id: "hunt_offer",
            text: "Need a creature dealt with?",
            next: "offer_hunt",
            conditions: [{ kind: "quest", questId: "side_hunt", status: "available" }],
          },
          {
            id: "visit_offer",
            text: "Need someone to find Emberfall?",
            next: "offer_visit",
            conditions: [{ kind: "quest", questId: "side_visit", status: "available" }],
          },
          {
            id: "deliver_supplies",
            text: "I have the supplies from town.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_deliver", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_deliver" }],
          },
          {
            id: "hunt_progress",
            text: "About the creature...",
            next: "hunt_progress",
            conditions: [{ kind: "quest", questId: "side_hunt", status: "active" }],
          },
          {
            id: "visit_progress",
            text: "About Emberfall...",
            next: "visit_progress",
            conditions: [{ kind: "quest", questId: "side_visit", status: "active" }],
          },
          {
            id: "deliver_medicine",
            text: "I have medicine from the neighbor.",
            next: "delivered",
            conditions: [{ kind: "quest", questId: "side_medicine", status: "deliverable" }],
            effects: [{ kind: "deliverQuest", questId: "side_medicine" }],
          },
          {
            id: "deep_hunt_offer",
            text: "Need more creatures cleared?",
            next: "offer_deep_hunt",
            conditions: [{ kind: "quest", questId: "side_deep_hunt", status: "available" }],
          },
          {
            id: "deep_hunt_progress",
            text: "About the deeper tunnels...",
            next: "deep_hunt_progress",
            conditions: [{ kind: "quest", questId: "side_deep_hunt", status: "active" }],
          },
          {
            id: "salt_offer",
            text: "Can you carry salt up to the shop?",
            next: "offer_salt",
            conditions: [{ kind: "quest", questId: "side_salt", status: "available" }],
          },
          {
            id: "salt_progress",
            text: "About the salt for the town...",
            next: "salt_progress",
            conditions: [{ kind: "quest", questId: "side_salt", status: "active" }],
          },
          CHAT_CHOICE,
          LEAVE_CHOICE,
        ],
      },
      offer_hunt: {
        id: "offer_hunt",
        text: "One less creature near the entrance would help. Bring the rest of the dark no closer than it already is.",
        choices: [
          {
            id: "accept_hunt",
            text: "I will clear one.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_hunt" }],
          },
          { id: "not_now", text: "Not now.", next: null },
        ],
      },
      offer_visit: {
        id: "offer_visit",
        text: "Emberfall is below. Find it and tell me it still stands.",
        choices: [
          {
            id: "accept_visit",
            text: "I will find it.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_visit" }],
          },
          { id: "not_now", text: "Not now.", next: null },
        ],
      },
      offer_deep_hunt: {
        id: "offer_deep_hunt",
        text: "Three creatures in the deeper tunnels. Clear them and I will sleep easier.",
        choices: [
          {
            id: "accept_deep_hunt",
            text: "I will clear three.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_deep_hunt" }],
          },
          { id: "not_now", text: "Not now.", next: null },
        ],
      },
      offer_salt: {
        id: "offer_salt",
        text: "Two pinches of cave salt would keep the town's winter stores longer. Bring them up to the shop and it will pay you for the trouble.",
        choices: [
          {
            id: "accept_salt",
            text: "I will carry the salt up.",
            next: "accepted",
            effects: [{ kind: "acceptQuest", questId: "side_salt" }],
          },
          { id: "not_now", text: "Not now.", next: null },
        ],
      },
      accepted: {
        id: "accepted",
        text: "The journal will remember it for you. Come back in one piece.",
        choices: [{ id: "close", text: "I will.", next: null }],
      },
      hunt_progress: {
        id: "hunt_progress",
        text: "The tunnels still have teeth. Find one and make it someone else's problem.",
        choices: [{ id: "close", text: "I will.", next: null }],
      },
      visit_progress: {
        id: "visit_progress",
        text: "Emberfall is down past the first drop. Its people are worth finding.",
        choices: [{ id: "close", text: "I will find it.", next: null }],
      },
      deep_hunt_progress: {
        id: "deep_hunt_progress",
        text: "Three creatures. The deeper tunnels are still too loud.",
        choices: [{ id: "close", text: "I will.", next: null }],
      },
      salt_progress: {
        id: "salt_progress",
        text: "Two pinches of cave salt, up at the shop. The dry galleries sweat it in pale flakes.",
        choices: [{ id: "close", text: "I will find it.", next: null }],
      },
      ...CHAT_NODES,
    },
  },
  hollow_warden: {
    id: "hollow_warden",
    start: "start",
    nodes: {
      start: {
        id: "start",
        text: 'The Hollow Warden stands where the Current gathers, a shape of old light and borrowed iron. "Six hands made this place," it says. "Six pieces can decide what it becomes."',
        choices: [
          {
            id: "bind_current",
            text: "Bind the Current into the Warden and end the drain.",
            next: null,
            conditions: [
              { kind: "quest", questId: "face_the_warden", status: "completed" },
              ...FINALE_PART_CONDITIONS,
            ],
            effects: [{ kind: "ending", ending: ENDING_IDS[0]! }],
          },
          {
            id: "seal_resonator",
            text: "Seal the Resonator and close the way between worlds.",
            next: null,
            conditions: [
              { kind: "quest", questId: "face_the_warden", status: "completed" },
              ...FINALE_PART_CONDITIONS,
            ],
            effects: [{ kind: "ending", ending: ENDING_IDS[1]! }],
          },
          {
            id: "leave",
            text: "Not yet. I need to think.",
            next: null,
          },
        ],
      },
    },
  },
};

export function getDialogueTree(id: string): DialogueTree | undefined {
  return Object.hasOwn(DIALOGUE_TREES, id)
    ? (DIALOGUE_TREES as Record<string, DialogueTree>)[id]
    : undefined;
}
