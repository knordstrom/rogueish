import { describe, expect, it } from "vitest";
import { cameraTarget, clamp, easeCamera, moveCamera } from "../../src/ui/camera";

describe("camera", () => {
  it("centres the player and clamps at the map edges", () => {
    expect(cameraTarget({ x: 5, y: 5 }, 20, 20, 100, 100)).toEqual({ x: 16, y: 16 });
    expect(cameraTarget({ x: 0, y: 0 }, 20, 20, 100, 100)).toEqual({ x: 0, y: 0 });
    expect(cameraTarget({ x: 19, y: 19 }, 20, 20, 100, 100)).toEqual({ x: 140, y: 140 });
    expect(cameraTarget({ x: 2, y: 2 }, 5, 5, 100, 100)).toEqual({ x: -20, y: -20 });
  });

  it("snaps to the target when reduced motion is active", () => {
    const current = { x: 0, y: 0 };
    const target = { x: 100, y: 100 };

    expect(moveCamera(current, target, 1, true)).toEqual(target);
    expect(moveCamera(current, target, 1, true)).toBe(target);

    const eased = moveCamera(current, target, 1, false);
    expect(eased).toEqual(easeCamera(current, target, 1));
    expect(eased).not.toEqual(target);
  });

  it("eases toward the target and clamps clock input", () => {
    const current = { x: 0, y: 0 };
    const target = { x: 100, y: 100 };
    const eased = easeCamera(current, target, 1);
    const still = easeCamera(current, target, 0);
    const rewound = easeCamera(current, target, -1);

    expect(eased.x).toBeGreaterThan(99);
    expect(eased.x).toBeLessThan(100);
    expect(eased.y).toBeGreaterThan(99);
    expect(still).toEqual(current);
    expect(rewound).toEqual(current);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});
