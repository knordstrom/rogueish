export function MapPane() {
  return (
    <section className="map-pane" data-testid="map-pane" aria-label="Map">
      <canvas className="map-canvas" role="img" aria-label="Map viewport">
        Map viewport
      </canvas>
      <div className="map-placeholder" aria-hidden="true">
        <span className="map-kicker">The world</span>
        <span className="map-note">Map renderer · 1024 px minimum</span>
      </div>
    </section>
  );
}
