import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TabbedSidebar } from "../../src/components/TabbedSidebar";

describe("TabbedSidebar", () => {
  it("accepts a controlled active panel", () => {
    const onPanelChange = vi.fn();
    const { rerender } = render(<TabbedSidebar activePanel="pack" onPanelChange={onPanelChange} />);

    expect(screen.getByRole("tab", { name: "Pack" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent(
      "Inventory and equipment will appear here.",
    );

    rerender(<TabbedSidebar activePanel="craft" onPanelChange={onPanelChange} />);
    expect(screen.getByRole("tab", { name: "Craft" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Known recipes will appear here.");
  });

  it("reports the selected panel when a tab is clicked", async () => {
    const user = userEvent.setup();
    const onPanelChange = vi.fn();
    render(<TabbedSidebar onPanelChange={onPanelChange} />);

    await user.click(screen.getByRole("tab", { name: "Pack" }));
    expect(onPanelChange).toHaveBeenCalledWith("pack");
    expect(screen.getByRole("tab", { name: "Pack" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent(
      "Inventory and equipment will appear here.",
    );

    await user.click(screen.getByRole("tab", { name: "Log" }));
    expect(onPanelChange).toHaveBeenCalledWith("log");
  });
});
