import type { ReactNode } from "react";

type MapPaneProps = {
  children: ReactNode;
  footer?: ReactNode;
};

export function MapPane({ children, footer }: MapPaneProps) {
  return (
    <section className="map-pane" data-testid="map-pane" aria-label="Map">
      <div className="map-surface" data-testid="map-surface">
        {children}
      </div>
      {footer ? <div className="map-footer">{footer}</div> : null}
    </section>
  );
}
