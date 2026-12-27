import { useState } from "react";
import type { ReactNode } from "react";

const PANELS = {
  character: {
    label: "Character",
    title: "Character and skills",
    body: "Abilities, class ranks, and skill trees will appear here.",
  },
  pack: {
    label: "Pack",
    title: "Pack",
    body: "Inventory and equipment will appear here.",
  },
  journal: {
    label: "Journal",
    title: "Journal",
    body: "Quests and story notes will appear here.",
  },
  log: {
    label: "Log",
    title: "Log",
    body: "Combat and world events will appear here.",
  },
  craft: {
    label: "Craft",
    title: "Craft",
    body: "Known recipes will appear here.",
  },
} as const;

export type SidebarPanelId = keyof typeof PANELS;

const PANEL_IDS = Object.keys(PANELS) as SidebarPanelId[];

type TabbedSidebarProps = {
  activePanel?: SidebarPanelId;
  characterPanel?: ReactNode;
  packPanel?: ReactNode;
  statusPanel?: ReactNode;
  logPanel?: ReactNode;
  journalPanel?: ReactNode;
  craftPanel?: ReactNode;
  onPanelChange?: (panel: SidebarPanelId) => void;
};

export function TabbedSidebar({
  activePanel,
  characterPanel,
  packPanel,
  statusPanel,
  logPanel,
  journalPanel,
  craftPanel,
  onPanelChange,
}: TabbedSidebarProps) {
  const [uncontrolledPanel, setUncontrolledPanel] = useState<SidebarPanelId>("character");
  const active = activePanel ?? uncontrolledPanel;
  const panel = PANELS[active];

  return (
    <aside className="sidebar" data-testid="tabbed-sidebar" aria-label="Game panels">
      {statusPanel}
      <div className="tablist" role="tablist" aria-label="Game panels">
        {PANEL_IDS.map((id) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            className="tab"
            aria-selected={active === id}
            aria-controls={`panel-${id}`}
            onClick={() => {
              if (activePanel === undefined) {
                setUncontrolledPanel(id);
              }

              onPanelChange?.(id);
            }}
          >
            {PANELS[id].label}
          </button>
        ))}
      </div>
      <div
        className="panel-body"
        id={`panel-${active}`}
        role="tabpanel"
        aria-labelledby={`tab-${active}`}
      >
        {active === "character" && characterPanel ? (
          characterPanel
        ) : active === "pack" && packPanel ? (
          packPanel
        ) : active === "journal" && journalPanel ? (
          journalPanel
        ) : active === "log" && logPanel ? (
          logPanel
        ) : active === "craft" && craftPanel ? (
          craftPanel
        ) : (
          <>
            <h2>{panel.title}</h2>
            <p>{panel.body}</p>
          </>
        )}
      </div>
    </aside>
  );
}
