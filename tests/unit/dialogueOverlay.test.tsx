import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DIALOGUE_TREES } from "../../src/content/dialogue";
import type { DialogueTree } from "../../src/content/dialogue";
import { getNpcTemplate } from "../../src/content/npcs";
import { DialogueOverlay } from "../../src/components/DialogueOverlay";
import { dispatch } from "../../src/engine/commands";
import { dialogueNode, openDialogue } from "../../src/engine/dialogue";
import { createGame } from "../../src/engine/game";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

function townGame() {
  return { ...createGame(12345), currentArea: "town" as const };
}

function openNeighbourDialogue() {
  return openDialogue(townGame(), "town_neighbor");
}

describe("DialogueOverlay", () => {
  it("shows the NPC, node text, and choices and routes a choice command", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onClose = vi.fn();
    const game = openNeighbourDialogue();
    const node = dialogueNode(game);
    const npc = (game.npcs.town ?? []).find((entry) => entry.id === "town_neighbor")!;

    expect(node).not.toBeNull();
    render(<DialogueOverlay game={game} onCommand={onCommand} onClose={onClose} />);

    expect(screen.getByRole("dialog", { name: `Talk to ${npc.name}` })).toBeInTheDocument();
    expect(screen.getByText(node!.text)).toBeInTheDocument();
    expect(screen.getByText(npc.name)).toBeInTheDocument();

    const glyph = screen.getByText("@");
    expect(glyph).toBeInTheDocument();
    expect(glyph).toHaveStyle({ color: npc.color, borderColor: npc.color });

    await user.click(screen.getByRole("button", { name: "Share a little news." }));

    expect(onCommand).toHaveBeenCalledWith({ type: "dialogueChoice", choiceId: "chat" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes through onClose instead of dispatching a close command", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onClose = vi.fn();
    render(
      <DialogueOverlay game={openNeighbourDialogue()} onCommand={onCommand} onClose={onClose} />,
    );

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("falls back to template identity when the local NPC is missing and can find one elsewhere", () => {
    const base = townGame();
    const template = getNpcTemplate("town_neighbor")!;
    const noNpcs = {
      ...base,
      npcs: { ...base.npcs, town: [] },
      dialogue: { npcId: "town_neighbor", nodeId: "start" as const },
    };
    const { unmount } = render(
      <DialogueOverlay game={noNpcs} onCommand={vi.fn()} onClose={vi.fn()} />,
    );

    expect(
      screen.getByRole("dialog", { name: `Talk to ${template.names[0]}` }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Neighbor").length).toBeGreaterThan(0);
    unmount();

    const npc = base.npcs.town!.find((entry) => entry.id === "town_neighbor")!;
    const moved = {
      ...base,
      npcs: { ...base.npcs, town: [], home: [npc] },
      dialogue: { npcId: "town_neighbor", nodeId: "start" as const },
    };
    render(<DialogueOverlay game={moved} onCommand={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: `Talk to ${npc.name}` })).toBeInTheDocument();
    expect(screen.getByText("@")).toHaveStyle({ color: npc.color, borderColor: npc.color });
  });

  it("renders a silent node for an unknown template without choices", () => {
    const tree = {
      id: "nobody",
      start: "start",
      nodes: { start: { id: "start", text: "Silence.", choices: [] } },
    } satisfies DialogueTree;
    DIALOGUE_TREES.nobody = tree;

    try {
      const game = {
        ...townGame(),
        npcs: { ...townGame().npcs, town: [] },
        dialogue: { npcId: "nobody", nodeId: "start" },
      };
      render(<DialogueOverlay game={game} onCommand={vi.fn()} onClose={vi.fn()} />);

      expect(screen.getByRole("dialog", { name: "Talk to nobody" })).toBeInTheDocument();
      expect(screen.getByText("Silence.")).toBeInTheDocument();
      expect(screen.getByText("Nothing more to say.")).toBeInTheDocument();
      expect(screen.getByText("?")).toBeInTheDocument();
      expect(screen.getAllByText("Conversation").length).toBeGreaterThan(0);
    } finally {
      delete DIALOGUE_TREES.nobody;
    }
  });

  it("does not render when there is no dialogue node", () => {
    const onCommand = vi.fn();
    const onClose = vi.fn();
    const game = townGame();
    const { container, rerender } = render(
      <DialogueOverlay game={game} onCommand={onCommand} onClose={onClose} />,
    );

    expect(container).toBeEmptyDOMElement();

    rerender(
      <DialogueOverlay
        game={{ ...game, dialogue: { npcId: "town_neighbor", nodeId: "missing" } }}
        onCommand={onCommand}
        onClose={onClose}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("moves focus inside, traps it, closes with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onClose = vi.fn();
    const game = openNeighbourDialogue();
    const Harness = createDialogHarness((close) => (
      <DialogueOverlay
        game={game}
        onCommand={onCommand}
        onClose={() => {
          onClose();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: /Talk to/ });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(onCommand).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("recovers focus inside the dialog when a choice replaces the focused button", async () => {
    const user = userEvent.setup();

    function InteractiveDialogue() {
      const [game, setGame] = useState(() => openNeighbourDialogue());

      return (
        <DialogueOverlay
          game={game}
          onCommand={(command) => setGame((current) => dispatch(current, command))}
          onClose={() => undefined}
        />
      );
    }

    render(<InteractiveDialogue />);
    const dialog = screen.getByRole("dialog", { name: /Talk to/ });
    await user.click(within(dialog).getByRole("button", { name: "Share a little news." }));

    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Leave." })).toBeVisible(),
    );
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
  });
});
