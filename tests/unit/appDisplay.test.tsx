import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import {
  DEFAULT_DISPLAY_PREFERENCES,
  DISPLAY_PREFERENCES_STORAGE_KEY,
} from "../../src/platform/displayPreferences";
import { useDisplayPreferences } from "../../src/ui/useDisplayPreferences";
import { completeNewGameWizard } from "./newGameWizardHelpers";

vi.mock("../../src/ui/GameCanvas", () => ({
  GameCanvas: ({ reducedMotion = false }: { reducedMotion?: boolean }) => (
    <canvas
      role="img"
      aria-label="Map viewport"
      data-testid="game-canvas"
      data-reduced-motion={String(reducedMotion)}
    >
      Map viewport
    </canvas>
  ),
}));

const originalMatchMedia = window.matchMedia;

function mockReducedMotion(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;

  vi.spyOn(window, "matchMedia").mockReturnValue(query);

  return {
    setMatches(next: boolean) {
      matches = next;

      for (const listener of listeners) {
        listener();
      }
    },
  };
}

function displayButton(): HTMLElement {
  return screen.getByRole("button", { name: "Display" });
}

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.textSize;
  delete document.documentElement.dataset.motion;
});

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.textSize;
  delete document.documentElement.dataset.motion;
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
});

describe("Display settings", () => {
  it("opens before a run, focuses the current text size, traps focus, and restores focus on Escape", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    const button = displayButton();
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    await user.click(button);

    const dialog = screen.getByRole("dialog", { name: "Display settings" });
    expect(within(dialog).getByRole("group", { name: "Text size" })).toBeInTheDocument();
    expect(within(dialog).getByRole("group", { name: "Reduced motion" })).toBeInTheDocument();

    const normal = within(dialog).getByRole("radio", { name: "Normal (default)" });
    const large = within(dialog).getByRole("radio", { name: "Large" });
    const system = within(dialog).getByRole("radio", { name: "System (default)" });
    const full = within(dialog).getByRole("radio", { name: "Full" });
    const close = within(dialog).getByRole("button", { name: "Close" });

    expect(normal).toBeChecked();
    expect(system).toBeChecked();
    expect(normal).toHaveFocus();
    expect(document.querySelector(".topbar")).toHaveAttribute("inert");
    expect(document.querySelector(".workspace")).toHaveAttribute("inert");

    await user.keyboard("{ArrowRight}");
    expect(large).toBeChecked();
    expect(large).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(normal).toBeChecked();
    expect(normal).toHaveFocus();

    await user.tab();
    expect(system).toHaveFocus();
    await user.tab({ shift: true });
    expect(normal).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(full).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(normal).toHaveFocus();

    await user.keyboard("?");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Display settings" })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("applies and persists both choices during a run without changing the run", async () => {
    const user = userEvent.setup();
    const view = render(<App createSeed={() => 12345} sync={false} />);
    await completeNewGameWizard({ name: "Tester" });

    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    await user.click(displayButton());
    const dialog = screen.getByRole("dialog", { name: "Display settings" });

    await user.click(within(dialog).getByRole("radio", { name: "Larger" }));
    expect(document.documentElement.dataset.textSize).toBe("larger");
    expect(document.documentElement.dataset.motion).toBe("full");
    expect(screen.getByTestId("game-canvas")).toHaveAttribute("data-reduced-motion", "false");

    await user.click(within(dialog).getByRole("radio", { name: "Reduced" }));
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(screen.getByTestId("game-canvas")).toHaveAttribute("data-reduced-motion", "true");
    expect(within(dialog).getByTestId("motion-status")).toHaveTextContent("Reduced motion is on.");
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY)!)).toEqual({
        textSize: "larger",
        motion: "reduced",
      }),
    );
    expect(window.localStorage.length).toBe(1);
    expect(window.localStorage.key(0)).toBe(DISPLAY_PREFERENCES_STORAGE_KEY);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Display settings" })).not.toBeInTheDocument();
    expect(displayButton()).toHaveFocus();
    expect(screen.getByTestId("turn-label")).toHaveTextContent("Turn 0");

    view.unmount();
    render(<App createSeed={() => 12345} sync={false} />);

    expect(document.documentElement.dataset.textSize).toBe("larger");
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(screen.getByTestId("game-canvas")).toHaveAttribute("data-reduced-motion", "true");

    await user.click(displayButton());
    const reopened = screen.getByRole("dialog", { name: "Display settings" });
    expect(within(reopened).getByRole("radio", { name: "Larger" })).toBeChecked();
    expect(within(reopened).getByRole("radio", { name: "Reduced" })).toBeChecked();
  });

  it("follows the system reduced-motion setting for System and lets explicit overrides win", async () => {
    const media = mockReducedMotion(true);
    const user = userEvent.setup();

    render(<App createSeed={() => 12345} sync={false} />);
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(screen.getByTestId("game-canvas")).toHaveAttribute("data-reduced-motion", "true");

    await user.click(displayButton());
    const dialog = screen.getByRole("dialog", { name: "Display settings" });
    const system = within(dialog).getByRole("radio", { name: "System (default)" });
    const status = within(dialog).getByTestId("motion-status");

    expect(system).toBeChecked();
    expect(status).toHaveTextContent(
      "Following your browser. Reduced motion is on in this browser.",
    );

    await user.click(within(dialog).getByRole("radio", { name: "Full" }));
    expect(document.documentElement.dataset.motion).toBe("full");
    expect(screen.getByTestId("game-canvas")).toHaveAttribute("data-reduced-motion", "false");
    expect(status).toHaveTextContent("Reduced motion is off.");

    await user.click(system);
    expect(document.documentElement.dataset.motion).toBe("reduced");

    act(() => media.setMatches(false));
    expect(document.documentElement.dataset.motion).toBe("full");
    expect(status).toHaveTextContent(
      "Following your browser. Reduced motion is off in this browser.",
    );

    act(() => media.setMatches(true));
    expect(document.documentElement.dataset.motion).toBe("reduced");
  });

  it("keeps the dialog working when preference storage reads and writes fail", async () => {
    const originalGetItem = Storage.prototype.getItem;
    const originalSetItem = Storage.prototype.setItem;
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (
      this: Storage,
      key: string,
    ) {
      if (key === DISPLAY_PREFERENCES_STORAGE_KEY) {
        throw new Error("storage blocked");
      }

      return originalGetItem.call(this, key);
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === DISPLAY_PREFERENCES_STORAGE_KEY) {
        throw new Error("storage blocked");
      }

      originalSetItem.call(this, key, value);
    });
    const user = userEvent.setup();
    const view = render(<App createSeed={() => 12345} sync={false} />);

    expect(document.documentElement.dataset.textSize).toBe("normal");
    expect(document.documentElement.dataset.motion).toBe("full");

    await user.click(displayButton());
    const dialog = screen.getByRole("dialog", { name: "Display settings" });
    await user.click(within(dialog).getByRole("radio", { name: "Large" }));
    await user.click(within(dialog).getByRole("radio", { name: "Reduced" }));

    expect(document.documentElement.dataset.textSize).toBe("large");
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(getItem).toHaveBeenCalled();
    expect(setItem).toHaveBeenCalled();

    view.unmount();
    render(<App createSeed={() => 12345} sync={false} />);

    expect(document.documentElement.dataset.textSize).toBe("normal");
    expect(document.documentElement.dataset.motion).toBe("full");
  });

  it("keeps in-memory choices when localStorage is completely unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    const { result } = renderHook(() => useDisplayPreferences());

    expect(result.current.preferences).toEqual(DEFAULT_DISPLAY_PREFERENCES);
    expect(document.documentElement.dataset.textSize).toBe("normal");
    expect(document.documentElement.dataset.motion).toBe("full");

    act(() => result.current.setTextSize("large"));
    act(() => result.current.setMotion("reduced"));

    expect(result.current.preferences).toEqual({ textSize: "large", motion: "reduced" });
    expect(document.documentElement.dataset.textSize).toBe("large");
    expect(document.documentElement.dataset.motion).toBe("reduced");
  });

  it("does not open the Help dialog while Display settings is open and isolates the top bar", async () => {
    const user = userEvent.setup();
    render(<App createSeed={() => 12345} sync={false} />);

    await user.click(displayButton());
    expect(screen.getByRole("dialog", { name: "Display settings" })).toBeInTheDocument();

    await user.keyboard("?");
    expect(screen.queryByRole("dialog", { name: "Help & Controls" })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Help (?)" }));
    expect(screen.getByRole("dialog", { name: "Help & Controls" })).toBeInTheDocument();
    expect(document.querySelector(".topbar")).toHaveAttribute("inert");
    expect(screen.queryByRole("dialog", { name: "Display settings" })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(document.querySelector(".topbar")).not.toHaveAttribute("inert");
    await user.click(displayButton());
    expect(screen.getByRole("dialog", { name: "Display settings" })).toBeInTheDocument();
  });
});
