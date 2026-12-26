import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../../src/App";

describe("App shell", () => {
  it("renders the header, map pane, and side panels", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "rogueish" })).toBeInTheDocument();
    expect(screen.getByTestId("character-pane")).toBeInTheDocument();
    expect(screen.getByTestId("map-pane")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Map viewport" })).toBeInTheDocument();
    expect(screen.getByTestId("tabbed-sidebar")).toBeInTheDocument();
  });

  it("switches between the sidebar panels", async () => {
    const user = userEvent.setup();
    render(<App />);

    const panels = [
      ["Pack", "Inventory and equipment will appear here."],
      ["Journal", "Quests and story notes will appear here."],
      ["Log", "Combat and world events will appear here."],
      ["Character", "Abilities, class ranks, and skill trees will appear here."],
    ] as const;

    for (const [tab, copy] of panels) {
      await user.click(screen.getByRole("tab", { name: tab }));
      expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tabpanel")).toHaveTextContent(copy);
    }
  });
});
