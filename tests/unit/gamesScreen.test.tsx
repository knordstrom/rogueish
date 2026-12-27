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
  onDeletePlayer: vi.fn(),
  onContinueAfterDeletion: vi.fn(),
  onResolvePlayerDeletion: vi.fn(),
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
      playerDeletion={null}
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
        playerDeletion={null}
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
      playerDeletion: null,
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

describe("GamesScreen delete-all player data", () => {
  function renderLive(overrides: Partial<React.ComponentProps<typeof GamesScreen>> = {}) {
    const handlers = callbacks();
    const props: React.ComponentProps<typeof GamesScreen> = {
      slots: [baseSlot],
      lease: null,
      limits,
      activeSlotId: null,
      currentClientInstanceId: "tab-mine",
      playerKey: "recovery-code",
      status: "saved",
      busy: false,
      error: null,
      legacyImportAvailable: false,
      playerDeletion: null,
      ...handlers,
      ...overrides,
    };
    const view = render(<GamesScreen {...props} />);
    return { handlers, props, view };
  }

  it("requires an explicit confirmation, focuses Cancel, traps focus, and cancels safely", async () => {
    const user = userEvent.setup();
    const { handlers } = renderLive();
    const gamesDialog = screen.getByRole("dialog", { name: "Games" });
    const danger = screen.getByRole("button", { name: "Delete all player data" });

    expect(screen.getByRole("heading", { name: "Danger zone" })).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Delete all player data?" }),
    ).not.toBeInTheDocument();

    await user.click(danger);

    const confirm = screen.getByRole("dialog", { name: "Delete all player data?" });
    expect(confirm).toHaveAccessibleDescription(/all game slots/);
    expect(confirm).toHaveAccessibleDescription(/not the same as deleting one slot/);
    expect(within(confirm).getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(gamesDialog).toHaveAttribute("inert");
    expect(gamesDialog).toHaveAttribute("aria-hidden", "true");

    await expectDialogFocusTrap(confirm, user);
    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Delete all player data?" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Games" })).toBeInTheDocument();
    expect(gamesDialog).not.toHaveAttribute("inert");
    expect(gamesDialog).not.toHaveAttribute("aria-hidden");
    await waitFor(() => expect(danger).toHaveFocus());
    expect(handlers.onDeletePlayer).not.toHaveBeenCalled();
    expect(handlers.onDelete).not.toHaveBeenCalled();
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it("routes confirmation once and shows busy and error states in the confirmation", async () => {
    const user = userEvent.setup();
    const { handlers, props, view } = renderLive();

    await user.click(screen.getByRole("button", { name: "Delete all player data" }));
    const confirm = screen.getByRole("dialog", { name: "Delete all player data?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete all data permanently" }));

    expect(handlers.onDeletePlayer).toHaveBeenCalledOnce();
    expect(handlers.onDelete).not.toHaveBeenCalled();

    view.rerender(<GamesScreen {...props} busy />);

    expect(
      within(confirm).getByRole("button", { name: "Deleting all player data..." }),
    ).toBeDisabled();
    expect(within(confirm).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Delete all player data?" })).toBeInTheDocument();

    view.rerender(<GamesScreen {...props} error="The save service is unreachable." />);

    expect(within(confirm).getByRole("alert")).toHaveTextContent(
      "The save service is unreachable.",
    );
    expect(
      within(confirm).getByRole("button", { name: "Delete all data permanently" }),
    ).toBeEnabled();
    expect(within(confirm).getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it("shows a success state that invalidates the old code and continues with a fresh identity", async () => {
    const user = userEvent.setup();
    const { handlers, props, view } = renderLive();

    await user.click(screen.getByRole("button", { name: "Delete all player data" }));
    expect(screen.getByRole("dialog", { name: "Delete all player data?" })).toBeInTheDocument();

    view.rerender(
      <GamesScreen {...props} playerDeletion={{ status: "deleted", playerId: "player-1" }} />,
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete all player data?" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "All player data deleted" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/old recovery code is invalid/i);
    expect(
      screen.queryByRole("button", { name: "Delete all player data" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Run" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("player-key")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New game" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Continue with a new identity" })).toHaveFocus(),
    );
    expect(handlers.onContinueAfterDeletion).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Continue with a new identity" }));

    expect(handlers.onContinueAfterDeletion).toHaveBeenCalledOnce();
    expect(handlers.onDeletePlayer).not.toHaveBeenCalled();
  });

  it("shows continuing busy and error states after deletion", () => {
    const { props, view } = renderLive({
      playerDeletion: { status: "deleted", playerId: null },
    });

    view.rerender(<GamesScreen {...props} busy error="The save service is unreachable." />);

    expect(screen.getByRole("button", { name: "Creating a new identity..." })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("The save service is unreachable.");
  });

  it("shows an explicit unconfirmed state and lets the player check again", async () => {
    const user = userEvent.setup();
    const { handlers } = renderLive({
      playerDeletion: { status: "unconfirmed" },
      error:
        "Player deletion could not be confirmed. Check again when the save service is reachable.",
    });

    expect(
      screen.getByRole("heading", { name: "Deletion could not be confirmed" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/will not be registered again/);
    expect(screen.getByRole("status")).toHaveTextContent(/local saves will not be imported/);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continue with a new identity" }),
    ).not.toBeInTheDocument();
    const check = screen.getByRole("button", { name: "Check deletion status" });
    expect(check).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(/could not be confirmed/);

    await user.click(check);

    expect(handlers.onResolvePlayerDeletion).toHaveBeenCalledOnce();
    expect(handlers.onContinueAfterDeletion).not.toHaveBeenCalled();
  });

  it("shows another tab's pending deletion without offering an action", () => {
    renderLive({ playerDeletion: { status: "pending" } });

    expect(screen.getByRole("heading", { name: "Deletion in progress" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Another tab started deleting/);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check deletion status" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continue with a new identity" }),
    ).not.toBeInTheDocument();
  });

  it("disables the danger-zone action while offline", () => {
    renderLive({ status: "offline", playerKey: "" });

    expect(screen.getByRole("button", { name: "Delete all player data" })).toBeDisabled();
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
