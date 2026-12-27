import { useEffect, useRef } from "react";
import { QUEST_MARKERS } from "../content/questMarkers";
import { buildDisplayGrid } from "../engine/display";
import type { DisplayCell, View } from "../engine/display";
import type { GameState } from "../engine/game";
import { cameraTarget, CELL_SIZE, moveCamera } from "./camera";

const FONT =
  'bold 11px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const MARKER_FONT =
  'bold 8px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

type GameCanvasProps = {
  state: GameState | null;
  reducedMotion?: boolean;
  onViewChange?: (view: View | null) => void;
};

/**
 * Per-tone opacity. Remembered cells keep their hue but draw dimmer than
 * visible ones; hidden cells are skipped entirely.
 */
const CELL_OPACITY: Record<DisplayCell["tone"], { glyph: number; background: number }> = {
  visible: { glyph: 1, background: 0.18 },
  remembered: { glyph: 0.42, background: 0.08 },
  hidden: { glyph: 0, background: 0 },
};

export function GameCanvas({ state, reducedMotion = false, onViewChange }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const onViewChangeRef = useRef(onViewChange);
  const reducedMotionRef = useRef(reducedMotion);
  stateRef.current = state;
  onViewChangeRef.current = onViewChange;
  reducedMotionRef.current = reducedMotion;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) {
      return;
    }

    let viewportWidth = 0;
    let viewportHeight = 0;
    let frame = 0;
    let lastTime = 0;
    let cameraKey = "";
    let camera = { x: 0, y: 0 };
    let reportedView = "none";

    const reportView = (view: View | null) => {
      const key = view ? `${view.x},${view.y},${view.cols},${view.rows}` : "none";

      if (key === reportedView) {
        return;
      }

      reportedView = key;
      onViewChangeRef.current?.(view);
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const devicePixelRatio = window.devicePixelRatio || 1;
      viewportWidth = bounds.width;
      viewportHeight = bounds.height;
      canvas.width = Math.max(1, Math.round(bounds.width * devicePixelRatio));
      canvas.height = Math.max(1, Math.round(bounds.height * devicePixelRatio));
      context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    };

    const draw = (time: number) => {
      const deltaSeconds = lastTime === 0 ? 0 : Math.min(0.05, (time - lastTime) / 1000);
      const current = stateRef.current;
      const devicePixelRatio = window.devicePixelRatio || 1;

      lastTime = time;
      context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);

      if (!current || viewportWidth <= 0 || viewportHeight <= 0) {
        context.clearRect(0, 0, viewportWidth, viewportHeight);
        delete canvas.dataset.cameraTargetX;
        delete canvas.dataset.cameraTargetY;
        cameraKey = "";
        camera = { x: 0, y: 0 };
        reportView(null);
        frame = requestAnimationFrame(draw);
        return;
      }

      const area = current.areas[current.currentArea]!;
      const target = cameraTarget(
        current.player,
        area.map.width,
        area.map.height,
        viewportWidth,
        viewportHeight,
        CELL_SIZE,
      );
      const nextCameraKey = `${current.seed}:${current.currentArea}`;

      if (nextCameraKey !== cameraKey) {
        cameraKey = nextCameraKey;
        camera = target;
      } else {
        camera = moveCamera(camera, target, deltaSeconds, reducedMotionRef.current);
      }

      canvas.dataset.cameraX = String(Math.round(camera.x));
      canvas.dataset.cameraY = String(Math.round(camera.y));
      canvas.dataset.cameraTargetX = String(Math.round(target.x));
      canvas.dataset.cameraTargetY = String(Math.round(target.y));
      context.fillStyle = "#070c11";
      context.fillRect(0, 0, viewportWidth, viewportHeight);

      const left = Math.floor(camera.x / CELL_SIZE);
      const top = Math.floor(camera.y / CELL_SIZE);
      const cols = Math.ceil(viewportWidth / CELL_SIZE) + 1;
      const rows = Math.ceil(viewportHeight / CELL_SIZE) + 1;
      reportView({ x: left, y: top, cols, rows });
      const grid = buildDisplayGrid(current, { x: left, y: top, cols, rows });
      const offsetX = left * CELL_SIZE - camera.x;
      const offsetY = top * CELL_SIZE - camera.y;

      context.font = FONT;
      context.textAlign = "center";
      context.textBaseline = "middle";

      for (let row = 0; row < grid.length; row += 1) {
        const cells = grid[row]!;

        for (let column = 0; column < cells.length; column += 1) {
          const cell = cells[column]!;

          if (cell.tone === "hidden") {
            continue;
          }

          const opacity = CELL_OPACITY[cell.tone];
          const cellX = offsetX + column * CELL_SIZE;
          const cellY = offsetY + row * CELL_SIZE;

          context.fillStyle = cell.color;

          context.globalAlpha = opacity.background;
          context.fillRect(cellX, cellY, CELL_SIZE, CELL_SIZE);

          context.globalAlpha = opacity.glyph;
          context.fillText(cell.glyph, cellX + CELL_SIZE / 2, cellY + CELL_SIZE / 2);

          if (cell.marker) {
            const marker = QUEST_MARKERS[cell.marker];
            context.font = MARKER_FONT;
            context.fillStyle = marker.color;
            context.fillText(marker.glyph, cellX + CELL_SIZE - 3, cellY + 3);
            context.font = FONT;
          }
        }
      }

      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas ref={canvasRef} className="map-canvas" role="img" aria-label="Map viewport">
      Map viewport
    </canvas>
  );
}
