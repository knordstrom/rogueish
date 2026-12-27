import { useMemo, useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AdminDialog } from "../../src/components/AdminDialog";
import { ACTION_IDS, DEFAULT_KEYMAP, type Keymap } from "../../src/ui/keymap";
import { KeymapProvider } from "../../src/ui/keymapContext";

type AdminHarnessProps = {
  initial?: Keymap;
  persist?: boolean;
  onClose?: () => void;
  onChange?: (keymap: Keymap) => void;
  onReset?: () => void;
};

function AdminHarness({
  initial = DEFAULT_KEYMAP,
  persist = true,
  onClose = vi.fn(),
  onChange = vi.fn(),
  onReset = vi.fn(),
}: AdminHarnessProps) {
  const [keymap, setKeymap] = useState<Keymap>(initial);
  const value = useMemo(
    () => ({
      keymap,
      replaceKeymap: (next: Keymap) => {
        setKeymap(next);
        onChange(next);
        return persist;
      },
      resetKeymap: () => {
        setKeymap(DEFAULT_KEYMAP);
        onReset();
        return persist;
      },
    }),
    [keymap, onChange, onReset, persist],
  );

  return (
    <KeymapProvider value={value}>
      <AdminDialog onClose={onClose} />
    </KeymapProvider>
  );
}

describe("AdminDialog key bindings", () => {
  it("renders every bindable action, explains sprint, and starts with focus inside the modal", () => {
    render(<AdminHarness />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });

    for (const action of ACTION_IDS.filter((candidate) => candidate !== "sprint")) {
      expect(within(dialog).getByTestId(`binding-row-${action}`)).toBeInTheDocument();
    }

    expect(within(dialog).queryByTestId("binding-row-sprint")).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("sprint-note")).toHaveTextContent("Shift + any movement key");
    expect(within(dialog).getByTestId("sprint-note")).toHaveTextContent("not a single-key binding");
    expect(within(dialog).getByText(/Bindings are case-sensitive/)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Reset to ADOM defaults" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("captures keys, adds movement bindings, removes them, and returns focus to Add key", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<AdminHarness onChange={onChange} />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const moveUp = within(dialog).getByTestId("binding-row-moveUp");
    const addButton = within(moveUp).getByRole("button", { name: "Add key for Move up" });

    await user.click(addButton);
    expect(within(dialog).getByTestId("key-capture-status")).toHaveTextContent(
      "Press a key for Move up. Escape cancels.",
    );

    await user.keyboard("j");

    expect(
      within(moveUp).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByTestId("key-capture")).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ moveUp: ["ArrowUp", "8", "j"] }),
    );

    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    await user.keyboard("k");
    expect(
      within(moveUp).getByRole("button", { name: "Remove k from Move up" }),
    ).toBeInTheDocument();

    await user.click(within(moveUp).getByRole("button", { name: "Remove ↑ from Move up" }));

    expect(within(moveUp).queryByRole("button", { name: "Remove ↑ from Move up" })).toBeNull();
    expect(within(moveUp).getByRole("button", { name: "Add key for Move up" })).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ moveUp: ["8", "j", "k"] }));
  });

  it("rejects conflicts and duplicates with an accessible error naming the action", async () => {
    const user = userEvent.setup();
    render(<AdminHarness />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const moveUp = within(dialog).getByTestId("binding-row-moveUp");

    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    await user.keyboard("i");

    let alert = within(dialog).getByRole("alert");
    expect(alert).toHaveTextContent('Cannot bind "i" to Move up');
    expect(alert).toHaveTextContent("Inventory");
    expect(within(moveUp).queryByRole("button", { name: "Remove i from Move up" })).toBeNull();
    expect(within(dialog).getByTestId("key-capture")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowUp" });

    alert = within(dialog).getByRole("alert");
    expect(alert).toHaveTextContent("Move up already uses");
    expect(alert).toHaveTextContent("↑");
    expect(within(moveUp).getAllByRole("button", { name: /Remove .* from Move up/ })).toHaveLength(
      2,
    );

    await user.keyboard("j");

    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(
      within(moveUp).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();
  });

  it("cancels capture with Escape without closing the modal, then closes on the next Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<AdminHarness onClose={onClose} />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const moveUp = within(dialog).getByTestId("binding-row-moveUp");
    const addButton = within(moveUp).getByRole("button", { name: "Add key for Move up" });

    await user.click(addButton);
    expect(within(dialog).getByTestId("key-capture")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(within(dialog).queryByTestId("key-capture")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Admin" })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByTestId("key-bindings-status")).toHaveTextContent(
      "Key capture cancelled.",
    );
    expect(addButton).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not bind Tab or modifier-only keys and consumes them while capturing", async () => {
    const user = userEvent.setup();
    render(<AdminHarness />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const moveUp = within(dialog).getByTestId("binding-row-moveUp");
    const addButton = within(moveUp).getByRole("button", { name: "Add key for Move up" });

    await user.click(addButton);
    expect(addButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "Tab" });
    expect(addButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "Shift" });
    fireEvent.keyDown(window, { key: "Control" });
    fireEvent.keyDown(window, { key: "Alt" });
    fireEvent.keyDown(window, { key: "Meta" });

    expect(within(dialog).getByTestId("key-capture")).toBeInTheDocument();
    expect(within(dialog).getByTestId("key-capture-status")).toHaveTextContent(
      "Press a key for Move up. Escape cancels.",
    );
    expect(
      within(moveUp).queryByRole("button", { name: /Remove (Tab|Shift|Control|Alt|Meta)/ }),
    ).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "Cancel capture" }));
    expect(within(dialog).queryByTestId("key-capture")).not.toBeInTheDocument();

    await user.click(addButton);
    fireEvent.keyDown(window, { key: "j" });
    expect(
      within(moveUp).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();
  });

  it("keeps r and R distinct and rejects a case-sensitive conflict with Recipes", async () => {
    const user = userEvent.setup();
    render(<AdminHarness />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const wait = within(dialog).getByTestId("binding-row-wait");

    await user.click(within(wait).getByRole("button", { name: "Remove 5 from Wait" }));
    await user.click(within(wait).getByRole("button", { name: "Remove . from Wait" }));
    await user.click(within(wait).getByRole("button", { name: "Add key for Wait" }));
    await user.keyboard("q");
    await user.click(within(wait).getByRole("button", { name: "Add key for Wait" }));
    fireEvent.keyDown(window, { key: "Q", shiftKey: true });

    expect(within(wait).getByRole("button", { name: "Remove q from Wait" })).toBeInTheDocument();
    expect(within(wait).getByRole("button", { name: "Remove Q from Wait" })).toBeInTheDocument();

    const rest = within(dialog).getByTestId("binding-row-rest");
    await user.click(within(rest).getByRole("button", { name: "Add key for Rest" }));
    fireEvent.keyDown(window, { key: "R", shiftKey: true });

    const alert = within(dialog).getByRole("alert");
    expect(alert).toHaveTextContent(/Recipes/);
    expect(alert).toHaveTextContent(/R/);
    expect(within(rest).getByRole("button", { name: "Remove r from Rest" })).toBeInTheDocument();
    expect(within(rest).queryByRole("button", { name: "Remove R from Rest" })).toBeNull();
  });

  it("resets custom bindings to ADOM defaults and announces the reset", async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const custom: Keymap = {
      ...DEFAULT_KEYMAP,
      help: ["h"],
      wait: ["q"],
      moveUp: ["j"],
    };
    render(<AdminHarness initial={custom} onReset={onReset} />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    expect(within(dialog).getByRole("button", { name: "Remove h from Help" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Remove q from Wait" })).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Reset to ADOM defaults" }));

    expect(within(dialog).getByTestId("key-bindings-status")).toHaveTextContent(
      "All key bindings reset to ADOM defaults.",
    );
    expect(within(dialog).getByRole("button", { name: "Remove ? from Help" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Remove h from Help" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Remove 5 from Wait" })).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Remove ↑ from Move up" }),
    ).toBeInTheDocument();
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("shows Unbound when the last key for an action is removed", async () => {
    const user = userEvent.setup();
    render(<AdminHarness />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const look = within(dialog).getByTestId("binding-row-look");

    await user.click(within(look).getByRole("button", { name: "Remove l from Look" }));

    expect(within(look).getByText("Unbound")).toBeInTheDocument();
    expect(within(look).queryByRole("button", { name: /Remove .* from Look/ })).toBeNull();
  });

  it("applies changes in memory but warns that they will not persist when saving fails", async () => {
    const user = userEvent.setup();
    render(<AdminHarness persist={false} />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });
    const moveUp = within(dialog).getByTestId("binding-row-moveUp");

    await user.click(within(moveUp).getByRole("button", { name: "Add key for Move up" }));
    await user.keyboard("j");

    expect(
      within(moveUp).getByRole("button", { name: "Remove j from Move up" }),
    ).toBeInTheDocument();
    let notice = within(dialog).getByTestId("key-bindings-status");
    expect(notice).toHaveTextContent("Bound j to Move up in this session");
    expect(notice).toHaveTextContent("blocked saving");
    expect(notice).toHaveTextContent("will be lost on reload");

    await user.click(within(moveUp).getByRole("button", { name: "Remove j from Move up" }));

    notice = within(dialog).getByTestId("key-bindings-status");
    expect(notice).toHaveTextContent("Removed j from Move up in this session");
    expect(notice).toHaveTextContent("blocked saving");
    expect(notice).toHaveTextContent("will be lost on reload");
  });

  it("does not claim a failed reset was saved", async () => {
    const user = userEvent.setup();
    const custom: Keymap = {
      ...DEFAULT_KEYMAP,
      wait: ["q"],
      moveUp: ["j"],
    };
    render(<AdminHarness initial={custom} persist={false} />);

    const dialog = screen.getByRole("dialog", { name: "Admin" });

    await user.click(within(dialog).getByRole("button", { name: "Reset to ADOM defaults" }));

    const notice = within(dialog).getByTestId("key-bindings-status");
    expect(notice).toHaveTextContent("Reset to ADOM defaults in this session");
    expect(notice).toHaveTextContent("blocked clearing the saved bindings");
    expect(notice).toHaveTextContent("may return on reload");
    expect(notice).not.toHaveTextContent("All key bindings reset to ADOM defaults");
    expect(within(dialog).getByRole("button", { name: "Remove 5 from Wait" })).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Remove q from Wait" }),
    ).not.toBeInTheDocument();
  });
});
