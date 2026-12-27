import { useState } from "react";
import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useDialogFocus } from "../../src/ui/useDialogFocus";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

function TestDialog({
  label,
  onEscape,
  children,
  initialFocusSelector,
}: {
  label: string;
  onEscape: () => void;
  children?: ReactNode;
  initialFocusSelector?: string;
}) {
  const dialogRef = useDialogFocus<HTMLDivElement>({ initialFocusSelector, onEscape });

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
      {children}
    </div>
  );
}

describe("useDialogFocus", () => {
  it("moves focus to the preferred control and traps Tab and Shift+Tab", async () => {
    const user = userEvent.setup();
    const onEscape = vi.fn();
    const Harness = createDialogHarness((close) => (
      <TestDialog
        label="Test dialog"
        initialFocusSelector="#preferred"
        onEscape={() => {
          onEscape();
          close();
        }}
      >
        <button type="button">First</button>
        <input id="preferred" aria-label="Preferred" />
        <button type="button">Last</button>
      </TestDialog>
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Test dialog" });

    expect(screen.getByRole("textbox", { name: "Preferred" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");
    expect(onEscape).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("focuses the dialog itself when there are no focusable controls", async () => {
    const user = userEvent.setup();
    const onEscape = vi.fn();
    const Harness = createDialogHarness((close) => (
      <TestDialog
        label="Empty dialog"
        onEscape={() => {
          onEscape();
          close();
        }}
      />
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Empty dialog" });

    expect(dialog).toHaveFocus();
    await user.tab();
    expect(dialog).toHaveFocus();
    await user.tab({ shift: true });
    expect(dialog).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(onEscape).toHaveBeenCalledOnce();
    expect(opener).toHaveFocus();
  });

  it("keeps focus on the only control in the dialog", async () => {
    const user = userEvent.setup();
    const Harness = createDialogHarness((close) => (
      <TestDialog label="Single control" onEscape={close}>
        <button type="button">Only</button>
      </TestDialog>
    ));
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = screen.getByRole("dialog", { name: "Single control" });
    const only = screen.getByRole("button", { name: "Only" });

    expect(only).toHaveFocus();
    await user.tab();
    expect(only).toHaveFocus();
    await user.tab({ shift: true });
    expect(only).toHaveFocus();
    expect(dialog).toBeInTheDocument();
  });

  it("pulls focus back when it moves outside the dialog", async () => {
    const user = userEvent.setup();
    const Harness = createDialogHarness((close) => (
      <TestDialog label="Focus trap" onEscape={close}>
        <button type="button">Inside one</button>
        <button type="button">Inside two</button>
      </TestDialog>
    ));
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    expect(screen.getByRole("button", { name: "Inside one" })).toHaveFocus();

    opener.focus();
    expect(screen.getByRole("button", { name: "Inside one" })).toHaveFocus();

    const dialog = screen.getByRole("dialog", { name: "Focus trap" });
    dialog.focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Inside one" })).toHaveFocus();
  });

  it("stacks dialogs so only the top dialog handles Escape", async () => {
    const user = userEvent.setup();

    function StackedDialogs() {
      const [firstOpen, setFirstOpen] = useState(false);
      const [secondOpen, setSecondOpen] = useState(false);

      return (
        <>
          <button type="button" onClick={() => setFirstOpen(true)}>
            Open first
          </button>
          {firstOpen ? (
            <TestDialog label="First dialog" onEscape={() => setFirstOpen(false)}>
              <button type="button" onClick={() => setSecondOpen(true)}>
                Open second
              </button>
            </TestDialog>
          ) : null}
          {secondOpen ? (
            <TestDialog label="Second dialog" onEscape={() => setSecondOpen(false)}>
              <button type="button">Second action</button>
            </TestDialog>
          ) : null}
        </>
      );
    }

    render(<StackedDialogs />);

    const firstOpener = screen.getByRole("button", { name: "Open first" });
    await user.click(firstOpener);
    const firstDialog = screen.getByRole("dialog", { name: "First dialog" });
    const secondOpener = screen.getByRole("button", { name: "Open second" });
    expect(firstOpener).toHaveAttribute("inert");
    expect(firstOpener).toHaveAttribute("aria-hidden", "true");
    expect(firstDialog).not.toHaveAttribute("aria-hidden");
    expect(secondOpener).toHaveFocus();

    await user.click(secondOpener);
    expect(screen.getByRole("button", { name: "Second action" })).toHaveFocus();
    expect(firstDialog).toHaveAttribute("inert");
    expect(firstDialog).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("dialog", { name: "Second dialog" })).not.toHaveAttribute(
      "aria-hidden",
    );
    expect(firstOpener).toHaveAttribute("aria-hidden", "true");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Second dialog" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "First dialog" })).toBeInTheDocument();
    expect(firstDialog).not.toHaveAttribute("inert");
    expect(firstDialog).not.toHaveAttribute("aria-hidden");
    expect(firstOpener).toHaveAttribute("inert");
    expect(firstOpener).toHaveAttribute("aria-hidden", "true");
    expect(secondOpener).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "First dialog" })).not.toBeInTheDocument();
    expect(firstOpener).not.toHaveAttribute("inert");
    expect(firstOpener).not.toHaveAttribute("aria-hidden");
    expect(firstOpener).toHaveFocus();
  });

  it("restores prior inert and aria-hidden values on background siblings", async () => {
    const user = userEvent.setup();

    function PriorStateHarness() {
      const [open, setOpen] = useState(false);

      return (
        <>
          <div data-testid="already-inert" inert aria-hidden="true" />
          <div data-testid="not-hidden" aria-hidden="false" />
          <button type="button" onClick={() => setOpen(true)}>
            Open dialog
          </button>
          {open ? (
            <TestDialog label="Prior state dialog" onEscape={() => setOpen(false)}>
              <button type="button">Inside</button>
            </TestDialog>
          ) : null}
        </>
      );
    }

    render(<PriorStateHarness />);
    const alreadyInert = screen.getByTestId("already-inert");
    const notHidden = screen.getByTestId("not-hidden");
    const opener = screen.getByRole("button", { name: "Open dialog" });

    await user.click(opener);
    expect(alreadyInert).toHaveAttribute("aria-hidden", "true");
    expect(alreadyInert).toHaveAttribute("inert");
    expect(notHidden).toHaveAttribute("aria-hidden", "true");
    expect(notHidden).toHaveAttribute("inert");

    await user.keyboard("{Escape}");

    expect(alreadyInert).toHaveAttribute("aria-hidden", "true");
    expect(alreadyInert).toHaveAttribute("inert");
    expect(notHidden).toHaveAttribute("aria-hidden", "false");
    expect(notHidden).not.toHaveAttribute("inert");
    expect(opener).not.toHaveAttribute("inert");
    expect(opener).not.toHaveAttribute("aria-hidden");
  });

  it("recovers focus when the focused control is removed or disabled", async () => {
    const user = userEvent.setup();

    function RecoveryDialog({ onEscape }: { onEscape: () => void }) {
      const [showRemove, setShowRemove] = useState(true);
      const [disableSecond, setDisableSecond] = useState(false);

      return (
        <TestDialog label="Recovery dialog" onEscape={onEscape}>
          {showRemove ? (
            <button type="button" onClick={() => setShowRemove(false)}>
              Remove me
            </button>
          ) : null}
          <button type="button" onClick={() => setDisableSecond(true)} disabled={disableSecond}>
            Disable me
          </button>
          <button type="button">Stay</button>
        </TestDialog>
      );
    }

    const Harness = createDialogHarness((close) => <RecoveryDialog onEscape={close} />);
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));

    const removeMe = screen.getByRole("button", { name: "Remove me" });
    expect(removeMe).toHaveFocus();
    await user.click(removeMe);
    const disableMe = screen.getByRole("button", { name: "Disable me" });
    await waitFor(() => expect(disableMe).toHaveFocus());

    await user.click(disableMe);
    await waitFor(() => expect(screen.getByRole("button", { name: "Stay" })).toHaveFocus());
  });

  it("reclaims focus after the active control blurs to the document body", async () => {
    const user = userEvent.setup();
    const Harness = createDialogHarness((close) => (
      <TestDialog label="Blur dialog" onEscape={close}>
        <button type="button">Inside</button>
      </TestDialog>
    ));
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));

    const inside = screen.getByRole("button", { name: "Inside" });
    expect(inside).toHaveFocus();
    inside.blur();
    await waitFor(() => expect(inside).toHaveFocus());
  });

  it("waits a tick before reclaiming a blur so a click can finish moving focus", async () => {
    const user = userEvent.setup();
    const Harness = createDialogHarness((close) => (
      <TestDialog label="Deferred recovery dialog" onEscape={close}>
        <button type="button">Inside</button>
        <button type="button">Other</button>
      </TestDialog>
    ));
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));

    const inside = screen.getByRole("button", { name: "Inside" });
    expect(inside).toHaveFocus();
    inside.blur();
    await Promise.resolve();

    expect(inside).not.toHaveFocus();
    await waitFor(() => expect(inside).toHaveFocus());
  });

  it("scrolls wrapped and reclaimed controls into view", async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
      writable: true,
    });

    try {
      const Harness = createDialogHarness((close) => (
        <TestDialog label="Scroll dialog" onEscape={close}>
          <button type="button">First</button>
          <button type="button">Last</button>
        </TestDialog>
      ));
      render(<Harness />);
      await user.click(screen.getByRole("button", { name: "Open dialog" }));
      const first = screen.getByRole("button", { name: "First" });
      const last = screen.getByRole("button", { name: "Last" });
      expect(first).toHaveFocus();
      scrollIntoView.mockClear();

      await user.tab({ shift: true });
      expect(last).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalled();

      scrollIntoView.mockClear();
      last.blur();
      await waitFor(() => expect(first).toHaveFocus());
      expect(scrollIntoView).toHaveBeenCalled();
    } finally {
      if (original) {
        HTMLElement.prototype.scrollIntoView = original;
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      }
    }
  });

  it("keeps focus and uses the latest Escape handler across re-renders", async () => {
    const user = userEvent.setup();
    const firstEscape = vi.fn();
    const secondEscape = vi.fn();
    const { rerender } = render(
      <TestDialog label="Rerender dialog" initialFocusSelector="#preferred" onEscape={firstEscape}>
        <button type="button">First</button>
        <input id="preferred" aria-label="Preferred" />
        <button type="button">Last</button>
      </TestDialog>,
    );

    expect(screen.getByRole("textbox", { name: "Preferred" })).toHaveFocus();

    rerender(
      <TestDialog label="Rerender dialog" initialFocusSelector="#other" onEscape={secondEscape}>
        <button type="button">First</button>
        <input id="preferred" aria-label="Preferred" />
        <input id="other" aria-label="Other" />
        <button type="button">Last</button>
      </TestDialog>,
    );

    expect(screen.getByRole("textbox", { name: "Preferred" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(firstEscape).not.toHaveBeenCalled();
    expect(secondEscape).toHaveBeenCalledOnce();
  });

  it.each(["missing", "disabled", "inert"] as const)(
    "falls back deterministically when the opener is %s",
    async (mode) => {
      const user = userEvent.setup();

      function FallbackHarness() {
        const [open, setOpen] = useState(false);
        const [broken, setBroken] = useState(false);
        const hidden = mode === "missing" && broken;

        return (
          <>
            <div>
              <div inert={mode === "inert" && broken}>
                {hidden ? null : (
                  <button
                    type="button"
                    disabled={mode === "disabled" && broken}
                    onClick={() => setOpen(true)}
                  >
                    Open dialog
                  </button>
                )}
              </div>
            </div>
            <button type="button">Fallback control</button>
            {open ? (
              <TestDialog label="Fallback dialog" onEscape={() => setOpen(false)}>
                <button type="button" onClick={() => setBroken(true)}>
                  Break opener
                </button>
              </TestDialog>
            ) : null}
          </>
        );
      }

      render(<FallbackHarness />);
      await user.click(screen.getByRole("button", { name: "Open dialog" }));
      await user.click(screen.getByRole("button", { name: "Break opener" }));
      await user.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Fallback control" })).toHaveFocus();
    },
  );

  it("skips controls hidden by an ancestor when choosing focus targets", async () => {
    const user = userEvent.setup();
    const Harness = createDialogHarness((close) => (
      <TestDialog label="Hidden controls" onEscape={close}>
        <div hidden>
          <button type="button">Hidden ancestor</button>
        </div>
        <div aria-hidden="true">
          <button type="button">Aria hidden ancestor</button>
        </div>
        <div style={{ display: "none" }}>
          <button type="button">Display none ancestor</button>
        </div>
        <button type="button">Visible control</button>
      </TestDialog>
    ));
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open dialog" }));

    const visible = screen.getByRole("button", { name: "Visible control" });
    expect(visible).toHaveFocus();
  });
});
