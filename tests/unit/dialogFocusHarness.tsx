import { useState } from "react";
import type { ReactNode } from "react";
import { expect } from "vitest";
import type { UserEvent } from "@testing-library/user-event";

export function createDialogHarness(renderDialog: (close: () => void) => ReactNode) {
  return function DialogHarness() {
    const [open, setOpen] = useState(false);

    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open dialog
        </button>
        {open ? renderDialog(() => setOpen(false)) : null}
      </>
    );
  };
}

export async function expectDialogFocusTrap(dialog: HTMLElement, user: UserEvent) {
  const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  expect(buttons.length).toBeGreaterThan(0);

  const first = buttons[0]!;
  const last = buttons[buttons.length - 1]!;

  first.focus();
  expect(first).toHaveFocus();
  await user.tab({ shift: true });
  expect(last).toHaveFocus();
  await user.tab();
  expect(first).toHaveFocus();
}
