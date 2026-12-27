import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  contrastRatioBetween,
  parseCssColor,
  requiredTextContrast,
  stackBackgrounds,
} from "../helpers/contrast";

const css = readFileSync("src/styles.css", "utf8");

/** The opaque dark surfaces text can be painted over. */
const SURFACES = [
  "#080d12",
  "#0b131b",
  "#0e1720",
  "#132130",
  "#0a121a",
  "#04080c",
  "#070c11",
  "#081018",
];

function token(name: string): string {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(css);
  expect(match, `${name} must be declared in src/styles.css`).not.toBeNull();
  return match![1]!.trim();
}

function declaredTextColors(): string[] {
  const values = [...css.matchAll(/^\s*color:\s*([^;]+);/gm)].map((match) =>
    match[1]!.replace(/\s*!important\s*$/, "").trim(),
  );
  const colors = new Set<string>();

  for (const value of values) {
    if (/^#[0-9a-f]{3,8}$/i.test(value)) {
      colors.add(value);
      continue;
    }

    const variable = /^var\((--[a-z-]+)\)$/.exec(value)?.[1];

    if (variable) {
      colors.add(token(variable));
    }
    // inherit/currentColor resolve through the element's context; their
    // ancestors' declarations are covered here instead.
  }

  return [...colors];
}

function declarationColor(selector: string, property: string): string | null {
  return declarationValue(selector, property)?.match(/#[0-9a-fA-F]{3,8}/)?.[0] ?? null;
}

function declarationValue(selector: string, property: string): string | null {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rule = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  const value = rule?.[1] && new RegExp(`${property}:\\s*([^;]+);`).exec(rule[1]);
  return value?.[1]?.trim() ?? null;
}

describe("contrast math", () => {
  it("matches the WCAG reference ratios and composites translucent layers", () => {
    expect(contrastRatioBetween("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatioBetween("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
    expect(contrastRatioBetween("#777777", "#ffffff")).toBeLessThan(4.5);
    expect(
      contrastRatio(
        parseCssColor("#8fa3b7")!,
        stackBackgrounds(["rgba(4, 8, 12, 0.96)", "#080d12"]),
      ),
    ).toBeGreaterThan(4.5);
    expect(requiredTextContrast(16, 400)).toBe(4.5);
    expect(requiredTextContrast(24, 400)).toBe(3);
    expect(requiredTextContrast(18.66, 700)).toBe(3);
    expect(requiredTextContrast(18.66, 400)).toBe(4.5);
  });
});

describe("static UI contrasts", () => {
  it("keeps every literal or token text colour, including !important, at 4.5:1 or better", () => {
    const colors = [...new Set([token("--muted"), token("--accent"), ...declaredTextColors()])];

    for (const color of colors) {
      for (const surface of SURFACES) {
        expect(
          contrastRatioBetween(color, surface),
          `${color} on ${surface} must reach 4.5:1`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps focus outlines and native control indicators at 3:1 or better", () => {
    const accent = token("--accent");
    const outlineColors = [
      ...new Set(
        [...css.matchAll(/^\s*outline:\s*\d+px\s+\w+\s+([^;]+);/gm)].map((match) =>
          match[1]!.trim(),
        ),
      ),
    ];

    expect(outlineColors).toEqual(["var(--accent)"]);

    for (const surface of SURFACES) {
      expect(contrastRatioBetween(accent, surface)).toBeGreaterThanOrEqual(3);
    }

    const accentColors = [
      ...new Set(
        [...css.matchAll(/^\s*accent-color:\s*([^;]+);/gm)].map((match) => match[1]!.trim()),
      ),
    ];

    for (const value of accentColors) {
      const color = value === "var(--accent)" ? accent : value;

      for (const surface of SURFACES) {
        expect(
          contrastRatioBetween(color, surface),
          `accent-color ${value} on ${surface} must reach 3:1`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keeps error, warning, and hover text readable on their tinted backgrounds", () => {
    const pairs: Array<[string, string[]]> = [
      ["#ffd6df", ["rgba(91, 61, 72, 0.35)", "#0e1720"]],
      ["#ffd6df", ["rgba(91, 61, 72, 0.25)", "#0e1720"]],
      ["#ffd6df", ["rgba(91, 61, 72, 0.35)", "rgba(4, 8, 12, 0.96)", "#080d12"]],
      ["#ffc3c9", ["rgba(4, 8, 12, 0.96)", "#080d12"]],
      ["#f1b6c3", ["#0b131b"]],
      ["#f0b9c5", ["#0e1720"]],
      ["#f5e9cf", ["rgba(230, 180, 93, 0.2)", "#0e1720"]],
      ["#cfe0ef", ["rgba(62, 90, 115, 0.18)", "#0e1720"]],
    ];

    for (const [foreground, layers] of pairs) {
      expect(
        contrastRatio(parseCssColor(foreground)!, stackBackgrounds(layers)),
        `${foreground} over ${layers.join(" / ")} must reach 4.5:1`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps text-entry boundaries at 3:1 against every app surface", () => {
    for (const selector of [".wizard-input", ".games-recovery-form input"]) {
      const color =
        declarationColor(selector, "border-color") ?? declarationColor(selector, "border");

      expect(color, `${selector} must declare a border colour`).not.toBeNull();

      for (const surface of SURFACES) {
        expect(
          contrastRatioBetween(color!, surface),
          `${selector} border ${color} on ${surface} must reach 3:1`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keeps the completed-quest state border at 3:1 against its card and surroundings", () => {
    const border = declarationValue(".journal-quest--completed", "border-color");

    expect(border, ".journal-quest--completed must declare a border colour").not.toBeNull();

    const color = parseCssColor(border!);
    const card = stackBackgrounds(["rgba(230, 180, 93, 0.05)", "#0e1720"]);
    const surroundings = stackBackgrounds(["#0e1720"]);

    expect(color).not.toBeNull();
    expect(contrastRatio(color!, card)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color!, surroundings)).toBeGreaterThanOrEqual(3);
  });

  it("paints placeholders with the muted token without a reduced opacity", () => {
    const rule = /input::placeholder,\s*textarea::placeholder\s*\{([^}]*)\}/.exec(css);

    expect(rule, "inputs and textareas must style ::placeholder explicitly").not.toBeNull();
    expect(rule![1]).toMatch(/color:\s*var\(--muted\)\s*;/);
    expect(rule![1]).toMatch(/opacity:\s*1\s*;/);

    const placeholder = parseCssColor(token("--muted"))!;
    const wizardSurface = stackBackgrounds([
      "rgba(8, 14, 20, 0.8)",
      "rgba(4, 8, 12, 0.96)",
      "#080d12",
    ]);
    const gamesSurface = stackBackgrounds(["#081018"]);

    expect(contrastRatio(placeholder, wizardSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(placeholder, gamesSurface)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the status separator legible even though it is decorative", () => {
    const separator = declarationValue(".status-separator", "color");

    expect(separator, ".status-separator must declare a colour").not.toBeNull();

    for (const surface of SURFACES) {
      expect(contrastRatioBetween(separator!, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
