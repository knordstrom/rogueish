import type { ReactNode } from "react";

type MapPaneProps = {
  children: ReactNode;
};

export function MapPane({ children }: MapPaneProps) {
  return (
    <section className="map-pane" data-testid="map-pane" aria-label="Map">
      {children}
    </section>
  );
}
