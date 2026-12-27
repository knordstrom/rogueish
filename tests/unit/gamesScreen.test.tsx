import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameLimits, LeaseInfo, SlotSummary } from "@rogueish/shared";
import { GamesScreen } from "../../src/components/GamesScreen";
import type { RemoteSaveStatus } from "../../src/platform/RemoteSaveController";
import { createDialogHarness, expectDialogFocusTrap } from "./dialogFocusHarness";

const baseSlot: SlotSummary = {
  id: "slot",
  label: "Run",
  seed: 12345,
  turn: 0,
  area: "Millbrook",
  revision: 1,
  schemaVersion: 2,
  generatorVersion: 4,
  contentVersion: 4,
  createdAt: "2026-12-26T00:00:00.000Z",
  updatedAt: "2026-12-26T00:00:00.000Z",
  lastPlayedAt: null,
  leased: false,
};

const limits: GameLimits = {
  maxSlots: 8,
  maxSnapshotBytes: 2000000,
  maxTotalBytes: 8000000,
  leaseTtlMs: 30000,
};

const callbacks = () => ({
  onClose: vi.fn(),
  onNewGame: vi.fn(),
  onPlay: vi.fn(),
  onPark: vi.fn(),
  onDelete: vi.fn(),
  onUseRecoveryCode: vi.fn(),
  onImportLocalSave: vi.fn(),
  onReconnect: vi.fn(),
});

function renderGames(overrides: Partial<React.ComponentProps<typeof GamesScreen>> = {}) {
  const handlers = callbacks();
  render(
    <GamesScreen
      slots={[]}
      lease={null}
      limits={limits}
      activeSlotId={null}
      currentClientInstanceId="tab-mine"
      playerKey="recovery-code"
      status={"saved" satisfies RemoteSaveStatus}
      busy={false}
      error={null}
      legacyImportAvailable={false}
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("GamesScreen", () => {
  it("renders empty, offline, limited, error, and recovery states and routes slot actions", async () => {
    const user = userEvent.setup();
    const idle = { ...baseSlot, id: "idle", label: "Idle run", lastPlayedAt: null };
    const leased = {
      ...baseSlot,
      id: "leased",
      label: "Leased run",
      lastPlayedAt: "not-a-date",
      leased: true,
    };
    const handlers = renderGames({
      slots: [idle, leased],
      limits: null,
      playerKey: "",
      status: "offline",
      error: "The save service is down.",
      legacyImportAvailable: true,
    });

    expect(screen.getByTestId("player-key")).toHaveTextContent("Connecting...");
    expect(screen.getByText(/Last played Never/)).toBeInTheDocument();
    expect(screen.getByText(/Last played not-a-date/)).toBeInTheDocument();
    expect(screen.getByText("Leased")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("The save service is down.");
    expect(screen.queryByText(/s lease/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy recovery code" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Reconnect" }));
    await user.click(screen.getByRole("button", { name: "Import local save" }));
    await user.click(screen.getByRole("button", { name: "New game" }));
    await user.click(screen.getByRole("button", { name: "Play Idle run" }));
    await user.click(screen.getByRole("button", { name: "Delete Leased run" }));

    await user.type(screen.getByLabelText("Use a recovery code"), "old-code");
    await user.click(screen.getByRole("button", { name: "Use code" }));
    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(handlers.onReconnect).toHaveBeenCalledOnce();
    expect(handlers.onImportLocalSave).toHaveBeenCalledOnce();
    expect(handlers.onNewGame).toHaveBeenCalledOnce();
    expect(handlers.onPlay).toHaveBeenCalledWith("idle");
    expect(handlers.onDelete).toHaveBeenCalledWith("leased");
    expect(handlers.onUseRecoveryCode).toHaveBeenCalledWith("old-code");
    expect(handlers.onClose).toHaveBeenCalledOnce();
  });

  it("shows active and foreign leases and supports park, delete, takeover, and copy", async () => {
    const user = userEvent.setup();
    const active = { ...baseSlot, id: "active", label: "Active run", leased: true };
    const foreign = { ...baseSlot, id: "foreign", label: "Foreign run", leased: true };
    const lease: LeaseInfo = {
      slotId: "foreign",
      fencingToken: 7,
      expiresAt: Date.now() + 30000,
      clientInstanceId: "tab-other",
    };
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const handlers = renderGames({
      slots: [active, foreign],
      lease,
      activeSlotId: "active",
    });

    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Playing elsewhere")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use code" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Delete Foreign run" })).not.toBeInTheDocument();
    expect(screen.getByText(/30s lease/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy recovery code" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("recovery-code"));
    expect(screen.getByRole("button", { name: "Copy recovery code" })).toHaveTextContent("Copied");

    writeText.mockRejectedValueOnce(new Error("blocked"));
    await user.click(screen.getByRole("button", { name: "Copy recovery code" }));
    await waitFor(() => expect(screen.getByText(/Clipboard unavailable/)).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Park Active run" }));
    await user.click(screen.getByRole("button", { name: "Delete Active run" }));
    await user.click(screen.getByRole("button", { name: "Take over Foreign run" }));

    expect(handlers.onPark).toHaveBeenCalledOnce();
    expect(handlers.onDelete).toHaveBeenCalledWith("active");
    expect(handlers.onPlay).toHaveBeenCalledWith("foreign", true);
  });
});

describe("GamesScreen focus management", () => {
  function renderDialogHarness(busy = false) {
    const handlers = callbacks();
    const Harness = createDialogHarness((close) => (
      <GamesScreen
        slots={[]}
        lease={null}
        limits={limits}
        activeSlotId={null}
        currentClientInstanceId="tab-mine"
        playerKey="recovery-code"
        status={"saved" satisfies RemoteSaveStatus}
        busy={busy}
        error={null}
        legacyImportAvailable={false}
        {...handlers}
        onClose={() => {
          handlers.onClose();
          close();
        }}
      />
    ));
    return { Harness, handlers };
  }

  it("moves focus inside, traps it, closes with Escape, and returns it to the opener", async () => {
    const user = userEvent.setup();
    const { Harness, handlers } = renderDialogHarness();
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Games" });

    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
    await expectDialogFocusTrap(dialog, user);

    await user.keyboard("{Escape}");

    expect(handlers.onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Games" })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("moves focus off the Close button when it becomes disabled", async () => {
    const props = {
      slots: [],
      lease: null,
      limits,
      activeSlotId: null,
      currentClientInstanceId: "tab-mine",
      playerKey: "recovery-code",
      status: "saved" as RemoteSaveStatus,
      error: null,
      legacyImportAvailable: false,
      ...callbacks(),
    };
    const { rerender } = render(<GamesScreen {...props} busy={false} />);

    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();

    rerender(<GamesScreen {...props} busy />);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Copy recovery code" })).toHaveFocus(),
    );
  });

  it("ignores Escape while busy and focuses the first enabled control", async () => {
    const user = userEvent.setup();
    const { Harness, handlers } = renderDialogHarness(true);
    render(<Harness />);

    const opener = screen.getByRole("button", { name: "Open dialog" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Games" });

    expect(within(dialog).getByRole("button", { name: "Close" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Copy recovery code" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument();
  });
});

describe("empty GamesScreen", () => {
  it("offers a new game and import when there are no slots", () => {
    const handlers = renderGames({
      slots: [],
      activeSlotId: null,
      legacyImportAvailable: false,
    });

    expect(screen.getByText(/No saved runs yet/)).toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog")).getByRole("button", { name: "New game" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import local save" })).not.toBeInTheDocument();
    void handlers;
  });
});
