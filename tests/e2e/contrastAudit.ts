import type { Page } from "@playwright/test";
import {
  contrastRatio,
  parseCssColor,
  requiredTextContrast,
  stackBackgrounds,
  type Rgba,
} from "../helpers/contrast";

/**
 * Browser-side contrast probes.
 *
 * The scan collects each rendered text node with the actual computed colours
 * and the ancestor background chain. Colours are turned into ratios in Node so
 * the same WCAG math backs these checks and the unit token tests.
 */
export type TextProbeKind = "text" | "value" | "placeholder";

export type TextProbe = {
  kind: TextProbeKind;
  text: string;
  selector: string;
  foreground: string;
  /** Element first, then ancestors through the root; canvas bases are inserted. */
  backgroundLayers: string[];
  /** True when a canvas/image sits behind the text; the ratio is approximate. */
  approximateBackdrop: boolean;
  fontSizePx: number;
  fontWeight: number;
  ariaHidden: boolean;
  /** Effective opacity of the text (placeholder opacity matters). */
  opacity: number;
};

type BrowserTextScan = {
  checked: number;
  skippedDisabled: number;
  skippedInert: number;
  skippedHidden: number;
  skippedCanvas: number;
  probes: TextProbe[];
};

export type ContrastViolation = {
  label: string;
  kind: TextProbeKind;
  selector: string;
  text: string;
  foreground: string;
  background: string;
  ratio: number;
  required: number;
  fontSizePx: number;
  fontWeight: number;
};

export type TextAuditResult = {
  label: string;
  checked: number;
  selectors: string[];
  approximateBackdrop: number;
  skipped: {
    disabled: number;
    inert: number;
    hidden: number;
    canvas: number;
  };
  violations: ContrastViolation[];
};

function formatColor(color: Rgba): string {
  return `rgba(${color.red.toFixed(1)}, ${color.green.toFixed(1)}, ${color.blue.toFixed(
    1,
  )}, ${color.alpha.toFixed(3)})`;
}

async function collectTextProbes(page: Page): Promise<BrowserTextScan> {
  return page.evaluate(() => {
    const TEXT_INPUT_TYPES = new Set([
      "text",
      "search",
      "email",
      "url",
      "tel",
      "password",
      "number",
    ]);
    const skipped = { disabled: 0, inert: 0, hidden: 0, canvas: 0 };

    function isHidden(element: Element): boolean {
      if (element.closest("[inert]")) {
        return false;
      }

      const style = window.getComputedStyle(element);

      if (style.display === "none" || style.visibility === "hidden") {
        return true;
      }

      if (element.getClientRects().length === 0) {
        return true;
      }

      for (let node: Element | null = element; node; node = node.parentElement) {
        if (Number.parseFloat(window.getComputedStyle(node).opacity) === 0) {
          return true;
        }
      }

      return false;
    }

    function describe(element: Element): string {
      const parts: string[] = [];

      for (
        let node: Element | null = element;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const id = node.id ? `#${node.id}` : "";
        const className = node.classList[0] ? `.${node.classList[0]}` : "";
        parts.unshift(`${node.tagName.toLowerCase()}${id}${className}`);

        if (parts.length === 4) {
          break;
        }
      }

      return parts.join(" > ");
    }

    function backgroundChain(element: Element): {
      layers: string[];
      approximateBackdrop: boolean;
    } {
      const layers: string[] = [];
      let approximateBackdrop = false;

      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = window.getComputedStyle(node);

        if (style.backgroundImage !== "none") {
          approximateBackdrop = true;
        }

        layers.push(style.backgroundColor);

        // Map legend and action panels sit over the canvas, which is a sibling
        // rather than an ancestor. Insert its CSS base so they are audited
        // against the surface a user actually sees.
        if (node.classList.contains("map-surface")) {
          const canvas = node.querySelector(":scope > canvas.map-canvas");

          if (canvas) {
            layers.push(window.getComputedStyle(canvas).backgroundColor);
            approximateBackdrop = true;
          }
        }
      }

      return { layers, approximateBackdrop };
    }

    function directText(element: Element): string {
      return Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    const probes: Array<{
      kind: "text" | "value" | "placeholder";
      text: string;
      selector: string;
      foreground: string;
      backgroundLayers: string[];
      approximateBackdrop: boolean;
      fontSizePx: number;
      fontWeight: number;
      ariaHidden: boolean;
      opacity: number;
    }> = [];
    let checked = 0;

    for (const element of Array.from(document.body.querySelectorAll("*"))) {
      if (element instanceof HTMLCanvasElement || element.closest("canvas")) {
        skipped.canvas += 1;
        continue;
      }

      if (element.closest("option, optgroup")) {
        continue;
      }

      if (element.closest(":disabled, [aria-disabled='true']")) {
        skipped.disabled += 1;
        continue;
      }

      if (element.closest("[inert]")) {
        skipped.inert += 1;
        continue;
      }

      if (isHidden(element)) {
        skipped.hidden += 1;
        continue;
      }

      const style = window.getComputedStyle(element);
      const background = backgroundChain(element);
      const ariaHidden = element.closest('[aria-hidden="true"]') !== null;
      const fontSizePx = Number.parseFloat(style.fontSize);
      const fontWeight =
        style.fontWeight === "bold" ? 700 : Number.parseInt(style.fontWeight, 10) || 400;
      const push = (
        kind: "text" | "value" | "placeholder",
        text: string,
        foreground: string,
        opacity = 1,
      ): void => {
        if (!text) {
          return;
        }

        checked += 1;
        probes.push({
          kind,
          text,
          selector: describe(element),
          foreground,
          backgroundLayers: background.layers,
          approximateBackdrop: background.approximateBackdrop,
          fontSizePx,
          fontWeight,
          ariaHidden,
          opacity,
        });
      };

      const pushPlaceholder = (placeholderText: string): void => {
        const placeholder = window.getComputedStyle(element, "::placeholder");
        push(
          "placeholder",
          placeholderText,
          placeholder.color,
          Number.parseFloat(placeholder.opacity) || 1,
        );
      };

      if (element instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(element.type)) {
        push("value", element.value.trim(), style.color);

        if (element.value.length === 0 && element.placeholder) {
          pushPlaceholder(element.placeholder);
        }

        continue;
      }

      if (element instanceof HTMLTextAreaElement) {
        push("value", element.value.trim(), style.color);

        if (element.value.length === 0 && element.placeholder) {
          pushPlaceholder(element.placeholder);
        }

        continue;
      }

      if (element instanceof HTMLSelectElement) {
        const selected = element.selectedOptions[0] ?? element.options[element.selectedIndex];
        push("value", selected?.textContent?.trim() ?? "", style.color);
        continue;
      }

      push("text", directText(element), style.color);
    }

    return {
      checked,
      skippedDisabled: skipped.disabled,
      skippedInert: skipped.inert,
      skippedHidden: skipped.hidden,
      skippedCanvas: skipped.canvas,
      probes,
    };
  });
}

/** Runs the rendered-text contrast scan and returns any deficient pairs. */
export async function runTextContrastAudit(page: Page, label: string): Promise<TextAuditResult> {
  const scan = await collectTextProbes(page);
  const violations: ContrastViolation[] = [];
  let approximateBackdrop = 0;

  for (const probe of scan.probes) {
    const foreground = parseCssColor(probe.foreground);

    if (!foreground) {
      continue;
    }

    const background = stackBackgrounds(probe.backgroundLayers);
    const effectiveForeground = {
      ...foreground,
      alpha: foreground.alpha * probe.opacity,
    };
    const ratio = contrastRatio(effectiveForeground, background);
    const required = requiredTextContrast(probe.fontSizePx, probe.fontWeight);

    if (probe.approximateBackdrop) {
      approximateBackdrop += 1;
    }

    // Keep a tiny tolerance for floating-point colour math at the boundary.
    if (ratio + 0.0001 < required) {
      violations.push({
        label,
        kind: probe.kind,
        selector: probe.selector,
        text: probe.text,
        foreground: probe.foreground,
        background: formatColor(background),
        ratio,
        required,
        fontSizePx: probe.fontSizePx,
        fontWeight: probe.fontWeight,
      });
    }
  }

  return {
    label,
    checked: scan.checked,
    selectors: [...new Set(scan.probes.map((probe) => probe.selector))],
    approximateBackdrop,
    skipped: {
      disabled: scan.skippedDisabled,
      inert: scan.skippedInert,
      hidden: scan.skippedHidden,
      canvas: scan.skippedCanvas,
    },
    violations,
  };
}

/** Human-readable lines for a failed assertion message. */
export function describeViolations(violations: readonly ContrastViolation[]): string {
  return violations
    .map(
      (violation) =>
        `[${violation.label}] ${violation.kind} "${violation.text.slice(0, 80)}" ` +
        `${violation.ratio.toFixed(2)}:1 (needs ${violation.required}:1) ` +
        `${violation.foreground} on ${violation.background} ` +
        `${violation.fontSizePx}px/${violation.fontWeight} at ${violation.selector}`,
    )
    .join("\n");
}

export type TextEntryBoundaryViolation = {
  label: string;
  selector: string;
  text: string;
  side: "top" | "right" | "bottom" | "left" | "fill";
  ratio: number;
  foreground?: string;
  background?: string;
};

export type TextEntryBoundaryAuditResult = {
  label: string;
  checked: number;
  selectors: string[];
  violations: TextEntryBoundaryViolation[];
};

/**
 * Text-entry controls must have a visible boundary at 3:1. A border on every
 * bordered side is measured against both the fill inside and the surface
 * outside; a control with no border falls back to fill-versus-surroundings.
 */
export async function runTextEntryBoundaryAudit(
  page: Page,
  label: string,
): Promise<TextEntryBoundaryAuditResult> {
  const scan = await page.evaluate(() => {
    const TEXT_INPUT_TYPES = new Set([
      "text",
      "search",
      "email",
      "url",
      "tel",
      "password",
      "number",
    ]);

    type Side = { side: "top" | "right" | "bottom" | "left"; width: number; color: string };
    type Chain = { layers: string[]; approximateBackdrop: boolean };

    function backgroundChain(element: Element): Chain {
      const layers: string[] = [];
      let approximateBackdrop = false;

      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = window.getComputedStyle(node);

        if (style.backgroundImage !== "none") {
          approximateBackdrop = true;
        }

        layers.push(style.backgroundColor);

        if (node.classList.contains("map-surface")) {
          const canvas = node.querySelector(":scope > canvas.map-canvas");

          if (canvas) {
            layers.push(window.getComputedStyle(canvas).backgroundColor);
            approximateBackdrop = true;
          }
        }
      }

      return { layers, approximateBackdrop };
    }

    function describe(element: Element): string {
      const parts: string[] = [];

      for (
        let node: Element | null = element;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const id = node.id ? `#${node.id}` : "";
        const className = node.classList[0] ? `.${node.classList[0]}` : "";
        parts.unshift(`${node.tagName.toLowerCase()}${id}${className}`);

        if (parts.length === 4) {
          break;
        }
      }

      return parts.join(" > ");
    }

    function textOf(element: Element): string {
      return (
        element.getAttribute("aria-label") ??
        element.getAttribute("placeholder") ??
        element.getAttribute("name") ??
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
    }

    function isCandidate(element: Element): boolean {
      if (
        element.closest("[inert]") ||
        element.closest('[aria-hidden="true"]') ||
        element.closest("canvas") ||
        element.closest(":disabled, [aria-disabled='true']")
      ) {
        return false;
      }

      const style = window.getComputedStyle(element);

      if (style.display === "none" || style.visibility === "hidden") {
        return false;
      }

      return element.getClientRects().length > 0;
    }

    const probes: Array<{
      selector: string;
      text: string;
      insideLayers: string[];
      outsideLayers: string[];
      approximateBackdrop: boolean;
      sides: Side[];
    }> = [];

    for (const element of Array.from(document.querySelectorAll("input, textarea, select"))) {
      const isTextInput = element instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(element.type);

      if (
        !isTextInput &&
        !(element instanceof HTMLTextAreaElement) &&
        !(element instanceof HTMLSelectElement)
      ) {
        continue;
      }

      if (!isCandidate(element)) {
        continue;
      }

      const style = window.getComputedStyle(element);
      const inside = backgroundChain(element);
      const parent = element.parentElement;
      const outside = parent ? backgroundChain(parent) : inside;
      const sides: Side[] = [];

      for (const name of ["Top", "Right", "Bottom", "Left"] as const) {
        const width = Number.parseFloat(
          style[`border${name}Width` as keyof CSSStyleDeclaration] as string,
        );

        if (width > 0) {
          sides.push({
            side: name.toLowerCase() as Side["side"],
            width,
            color: style[`border${name}Color` as keyof CSSStyleDeclaration] as string,
          });
        }
      }

      probes.push({
        selector: describe(element),
        text: textOf(element),
        insideLayers: inside.layers,
        outsideLayers: outside.layers,
        approximateBackdrop: inside.approximateBackdrop || outside.approximateBackdrop,
        sides,
      });
    }

    return { probes };
  });

  const violations: TextEntryBoundaryViolation[] = [];

  for (const probe of scan.probes) {
    const inside = stackBackgrounds(probe.insideLayers);
    const outside = stackBackgrounds(probe.outsideLayers);

    if (probe.sides.length === 0) {
      const ratio = contrastRatio(inside, outside);

      if (ratio + 0.0001 < 3) {
        violations.push({
          label,
          selector: probe.selector,
          text: probe.text,
          side: "fill",
          ratio,
          background: formatColor(outside),
        });
      }

      continue;
    }

    let worst: {
      side: TextEntryBoundaryViolation["side"];
      ratio: number;
      foreground: string;
      background: Rgba;
    } | null = null;

    for (const border of probe.sides) {
      const color = parseCssColor(border.color);

      if (!color || color.alpha === 0) {
        continue;
      }

      const onInside = contrastRatio(color, inside);
      const onOutside = contrastRatio(color, outside);
      const ratio = Math.min(onInside, onOutside);

      if (!worst || ratio < worst.ratio) {
        worst = {
          side: border.side,
          ratio,
          foreground: border.color,
          background: onInside <= onOutside ? inside : outside,
        };
      }
    }

    if (worst && worst.ratio + 0.0001 < 3) {
      violations.push({
        label,
        selector: probe.selector,
        text: probe.text,
        side: worst.side,
        ratio: worst.ratio,
        foreground: worst.foreground,
        background: formatColor(worst.background),
      });
    }
  }

  return {
    label,
    checked: scan.probes.length,
    selectors: [...new Set(scan.probes.map((probe) => probe.selector))],
    violations,
  };
}

/** A focus ring or state border, with the colours on both sides of it. */
export type IndicatorProbe = {
  kind: "outline" | "ancestor-outline" | "border" | "accent-color";
  color: string;
  widthPx: number;
  offsetPx: number;
  insideLayers: string[];
  outsideLayers: string[];
  approximateBackdrop: boolean;
};

export type FocusProbe = {
  selector: string;
  text: string;
  focusVisible: boolean;
  boxShadowChanged: boolean;
  indicators: IndicatorProbe[];
};

export type FocusViolation = {
  label: string;
  selector: string;
  text: string;
  reason: "missing-indicator" | "low-contrast";
  ratio?: number;
  background?: string;
  foreground?: string;
};

export type FocusAuditResult = {
  label: string;
  checked: number;
  selectors: string[];
  approximateBackdrop: number;
  notFocusVisible: number;
  violations: FocusViolation[];
};

const FOCUS_CANDIDATE_SELECTOR = "a[href], button, input, select, textarea, summary, [tabindex]";

/**
 * Focus indicators are measured while each control is focused through a
 * keyboard modality. The browser's :focus-visible is asserted for every probe
 * so a pointer-only style cannot accidentally pass.
 */
export async function runFocusContrastAudit(page: Page, label: string): Promise<FocusAuditResult> {
  // Establish keyboard modality; programmatic focus then resolves :focus-visible
  // the same way a Tab press does.
  await page.keyboard.press("Tab");

  const scan = await page.evaluate((candidateSelector) => {
    type Border = { width: number; color: string };
    type Borders = { top: Border; right: Border; bottom: Border; left: Border };
    type Chain = { layers: string[]; approximateBackdrop: boolean };

    function backgroundChain(element: Element): Chain {
      const layers: string[] = [];
      let approximateBackdrop = false;

      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = window.getComputedStyle(node);

        if (style.backgroundImage !== "none") {
          approximateBackdrop = true;
        }

        layers.push(style.backgroundColor);

        if (node.classList.contains("map-surface")) {
          const canvas = node.querySelector(":scope > canvas.map-canvas");

          if (canvas) {
            layers.push(window.getComputedStyle(canvas).backgroundColor);
            approximateBackdrop = true;
          }
        }
      }

      return { layers, approximateBackdrop };
    }

    function describe(element: Element): string {
      const parts: string[] = [];

      for (
        let node: Element | null = element;
        node && node !== document.body;
        node = node.parentElement
      ) {
        const id = node.id ? `#${node.id}` : "";
        const className = node.classList[0] ? `.${node.classList[0]}` : "";
        parts.unshift(`${node.tagName.toLowerCase()}${id}${className}`);

        if (parts.length === 4) {
          break;
        }
      }

      return parts.join(" > ");
    }

    function textOf(element: Element): string {
      return (
        element.getAttribute("aria-label") ??
        element.getAttribute("placeholder") ??
        element.textContent ??
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
    }

    function isCandidate(element: Element): boolean {
      if (
        element.closest("[inert]") ||
        element.closest('[aria-hidden="true"]') ||
        element.closest("canvas") ||
        element.closest(":disabled, [aria-disabled='true']")
      ) {
        return false;
      }

      const style = window.getComputedStyle(element);

      if (style.display === "none" || style.visibility === "hidden") {
        return false;
      }

      return element.getClientRects().length > 0;
    }

    function borders(element: Element): Borders {
      const style = window.getComputedStyle(element);
      const side = (name: "Top" | "Right" | "Bottom" | "Left"): Border => ({
        width: Number.parseFloat(
          style[`border${name}Width` as keyof CSSStyleDeclaration] as string,
        ),
        color: style[`border${name}Color` as keyof CSSStyleDeclaration] as string,
      });

      return { top: side("Top"), right: side("Right"), bottom: side("Bottom"), left: side("Left") };
    }

    const candidates = Array.from(document.querySelectorAll(candidateSelector)).filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement &&
        (element.tabIndex >= 0 ||
          (element.getAttribute("role") === "dialog" && element.tabIndex >= -1)) &&
        isCandidate(element),
    );
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    active?.blur();

    const baseline = new Map(
      candidates.map((element) => {
        const style = window.getComputedStyle(element);
        return [element, { borders: borders(element), boxShadow: style.boxShadow }] as const;
      }),
    );
    const probes: Array<{
      selector: string;
      text: string;
      focusVisible: boolean;
      boxShadowChanged: boolean;
      indicators: Array<{
        kind: "outline" | "ancestor-outline" | "border";
        color: string;
        widthPx: number;
        offsetPx: number;
        insideLayers: string[];
        outsideLayers: string[];
        approximateBackdrop: boolean;
      }>;
    }> = [];

    for (const element of candidates) {
      element.focus({ preventScroll: true });

      if (document.activeElement !== element) {
        continue;
      }

      const style = window.getComputedStyle(element);
      const inside = backgroundChain(element);
      const parent = element.parentElement;
      const outside = parent ? backgroundChain(parent) : inside;
      const indicators: Array<{
        kind: "outline" | "ancestor-outline" | "border";
        color: string;
        widthPx: number;
        offsetPx: number;
        insideLayers: string[];
        outsideLayers: string[];
        approximateBackdrop: boolean;
      }> = [];
      const outlineWidth = Number.parseFloat(style.outlineWidth) || 0;

      if (style.outlineStyle !== "none" && outlineWidth > 0) {
        indicators.push({
          kind: "outline",
          color: style.outlineColor,
          widthPx: outlineWidth,
          offsetPx: Number.parseFloat(style.outlineOffset) || 0,
          insideLayers: inside.layers,
          outsideLayers: outside.layers,
          approximateBackdrop: inside.approximateBackdrop || outside.approximateBackdrop,
        });
      }

      const before = baseline.get(element)!;
      const currentBorders = borders(element);

      for (const side of ["top", "right", "bottom", "left"] as const) {
        if (
          currentBorders[side].width > 0 &&
          currentBorders[side].color !== before.borders[side].color
        ) {
          indicators.push({
            kind: "border",
            color: currentBorders[side].color,
            widthPx: currentBorders[side].width,
            offsetPx: 0,
            insideLayers: inside.layers,
            outsideLayers: outside.layers,
            approximateBackdrop: inside.approximateBackdrop || outside.approximateBackdrop,
          });
        }
      }

      let ancestor = element.parentElement;

      for (let depth = 0; ancestor && depth < 4; depth += 1, ancestor = ancestor.parentElement) {
        if (!ancestor.matches(":focus-within")) {
          continue;
        }

        const ancestorStyle = window.getComputedStyle(ancestor);
        const ancestorOutlineWidth = Number.parseFloat(ancestorStyle.outlineWidth) || 0;

        if (ancestorStyle.outlineStyle === "none" || ancestorOutlineWidth <= 0) {
          continue;
        }

        const ancestorInside = backgroundChain(ancestor);
        const ancestorOutside = ancestor.parentElement
          ? backgroundChain(ancestor.parentElement)
          : ancestorInside;

        indicators.push({
          kind: "ancestor-outline",
          color: ancestorStyle.outlineColor,
          widthPx: ancestorOutlineWidth,
          offsetPx: Number.parseFloat(ancestorStyle.outlineOffset) || 0,
          insideLayers: ancestorInside.layers,
          outsideLayers: ancestorOutside.layers,
          approximateBackdrop:
            ancestorInside.approximateBackdrop || ancestorOutside.approximateBackdrop,
        });
      }

      probes.push({
        selector: describe(element),
        text: textOf(element),
        focusVisible: element.matches(":focus-visible"),
        boxShadowChanged: style.boxShadow !== before.boxShadow,
        indicators,
      });
    }

    if (active && active.isConnected) {
      active.focus({ preventScroll: true });
    }

    return { probes };
  }, FOCUS_CANDIDATE_SELECTOR);

  const violations: FocusViolation[] = [];
  let approximateBackdrop = 0;
  let notFocusVisible = 0;

  for (const probe of scan.probes) {
    if (!probe.focusVisible) {
      notFocusVisible += 1;
    }

    if (probe.indicators.length === 0) {
      violations.push({
        label,
        selector: probe.selector,
        text: probe.text,
        reason: "missing-indicator",
      });
      continue;
    }

    let best: { ratio: number; indicator: IndicatorProbe; background: Rgba } | null = null;

    for (const indicator of probe.indicators) {
      const color = parseCssColor(indicator.color);

      if (!color || color.alpha === 0) {
        continue;
      }

      const inside = stackBackgrounds(indicator.insideLayers);
      const outside = stackBackgrounds(indicator.outsideLayers);
      let ratio: number;
      let background: Rgba;

      if (indicator.kind === "border") {
        // A border is adjacent to both the control and its surroundings.
        const first = contrastRatio(color, inside);
        const second = contrastRatio(color, outside);
        ratio = Math.min(first, second);
        background = first <= second ? inside : outside;
      } else {
        background = indicator.offsetPx < 0 ? inside : outside;
        ratio = contrastRatio(color, background);
      }

      if (!best || ratio > best.ratio) {
        best = { ratio, indicator, background };
      }
    }

    if (!best) {
      violations.push({
        label,
        selector: probe.selector,
        text: probe.text,
        reason: "missing-indicator",
      });
      continue;
    }

    if (best.indicator.approximateBackdrop) {
      approximateBackdrop += 1;
    }

    if (best.ratio + 0.0001 < 3) {
      violations.push({
        label,
        selector: probe.selector,
        text: probe.text,
        reason: "low-contrast",
        ratio: best.ratio,
        foreground: best.indicator.color,
        background: formatColor(best.background),
      });
    }
  }

  return {
    label,
    checked: scan.probes.length,
    selectors: [...new Set(scan.probes.map((probe) => probe.selector))],
    approximateBackdrop,
    notFocusVisible,
    violations,
  };
}

export type StateViolation = {
  label: string;
  selector: string;
  text: string;
  reason: "missing-indicator" | "low-contrast";
  side?: "top" | "right" | "bottom" | "left";
  ratio?: number;
  foreground?: string;
  background?: string;
};

export type StateAuditResult = {
  label: string;
  checked: number;
  selectors: string[];
  matchedRules: string[];
  violations: StateViolation[];
};

type StateRule = { selector: string; baseline: string | null };

const STATE_RULES: readonly StateRule[] = [
  { selector: ".tab[aria-selected='true']", baseline: ".tab[aria-selected='false']" },
  {
    selector: ".calling-card--selected",
    baseline: ".calling-card:not(.calling-card--selected)",
  },
  {
    selector: ".preference-option:has(input:checked)",
    baseline: ".preference-option:not(:has(input:checked))",
  },
  {
    selector: ".games-card--active",
    baseline: ".games-card:not(.games-card--active)",
  },
  { selector: ".site-card--current", baseline: ".site-card:not(.site-card--current)" },
  { selector: ".skill-node--chosen", baseline: ".skill-node:not(.skill-node--chosen)" },
  {
    selector: ".journal-quest--completed",
    baseline: ".journal-quest:not(.journal-quest--completed)",
  },
  { selector: ".journal-tracked", baseline: null },
  {
    selector: ".map-legend-toggle[aria-expanded='true']",
    baseline: ".map-legend-toggle[aria-expanded='false']",
  },
  {
    selector: ".map-actions-toggle[aria-expanded='true']",
    baseline: ".map-actions-toggle[aria-expanded='false']",
  },
  { selector: ".admin-capture", baseline: null },
];

/**
 * Audits state indicators (selected, completed, expanded, capture) and the
 * author-controlled colours of progress bars and checked inputs. Native tracks
 * and control chrome remain user-agent determined.
 */
export async function runStateContrastAudit(page: Page, label: string): Promise<StateAuditResult> {
  const scan = await page.evaluate(
    ({ stateRules }) => {
      type Chain = { layers: string[]; approximateBackdrop: boolean };

      function backgroundChain(element: Element): Chain {
        const layers: string[] = [];
        let approximateBackdrop = false;

        for (let node: Element | null = element; node; node = node.parentElement) {
          const style = window.getComputedStyle(node);

          if (style.backgroundImage !== "none") {
            approximateBackdrop = true;
          }

          layers.push(style.backgroundColor);

          if (node.classList.contains("map-surface")) {
            const canvas = node.querySelector(":scope > canvas.map-canvas");

            if (canvas) {
              layers.push(window.getComputedStyle(canvas).backgroundColor);
              approximateBackdrop = true;
            }
          }
        }

        return { layers, approximateBackdrop };
      }

      function describe(element: Element): string {
        const parts: string[] = [];

        for (
          let node: Element | null = element;
          node && node !== document.body;
          node = node.parentElement
        ) {
          const id = node.id ? `#${node.id}` : "";
          const className = node.classList[0] ? `.${node.classList[0]}` : "";
          parts.unshift(`${node.tagName.toLowerCase()}${id}${className}`);

          if (parts.length === 4) {
            break;
          }
        }

        return parts.join(" > ");
      }

      function textOf(element: Element): string {
        return (element.getAttribute("aria-label") ?? element.textContent ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80);
      }

      function isVisible(element: Element): boolean {
        if (
          element.closest("[inert]") ||
          element.closest('[aria-hidden="true"]') ||
          element.closest("canvas")
        ) {
          return false;
        }

        const style = window.getComputedStyle(element);

        if (style.display === "none" || style.visibility === "hidden") {
          return false;
        }

        return element.getClientRects().length > 0;
      }

      type BorderSide = {
        side: "top" | "right" | "bottom" | "left";
        width: number;
        color: string;
      };

      const probes: Array<{
        selector: string;
        text: string;
        kind: "state-border" | "accent";
        insideLayers: string[];
        outsideLayers: string[];
        sides: BorderSide[];
        color?: string;
        rule: string | null;
      }> = [];

      function changedSides(element: Element, baselineElement: Element | undefined): BorderSide[] {
        const style = window.getComputedStyle(element);
        const baselineStyle = baselineElement ? window.getComputedStyle(baselineElement) : null;
        const sides: BorderSide[] = [];

        for (const name of ["Top", "Right", "Bottom", "Left"] as const) {
          const width = Number.parseFloat(
            style[`border${name}Width` as keyof CSSStyleDeclaration] as string,
          );

          if (width <= 0) {
            continue;
          }

          const color = style[`border${name}Color` as keyof CSSStyleDeclaration] as string;
          const baselineWidth = baselineStyle
            ? Number.parseFloat(
                baselineStyle[`border${name}Width` as keyof CSSStyleDeclaration] as string,
              )
            : 0;
          const baselineColor = baselineStyle
            ? (baselineStyle[`border${name}Color` as keyof CSSStyleDeclaration] as string)
            : null;

          if (baselineStyle && baselineWidth > 0 && baselineColor === color) {
            continue;
          }

          sides.push({
            side: name.toLowerCase() as BorderSide["side"],
            width,
            color,
          });
        }

        return sides;
      }

      for (const rule of stateRules) {
        const baselineElements = rule.baseline
          ? Array.from(document.querySelectorAll(rule.baseline)).filter(isVisible)
          : [];
        const baselineElement = baselineElements[0];

        for (const element of Array.from(document.querySelectorAll(rule.selector))) {
          if (!isVisible(element)) {
            continue;
          }

          const sides = changedSides(element, baselineElement);

          if (sides.length === 0) {
            continue;
          }

          const inside = backgroundChain(element);
          const parent = element.parentElement;
          const outside = parent ? backgroundChain(parent) : inside;

          probes.push({
            selector: describe(element),
            text: textOf(element),
            kind: "state-border",
            insideLayers: inside.layers,
            outsideLayers: outside.layers,
            sides,
            rule: rule.selector,
          });
        }
      }

      for (const element of Array.from(document.querySelectorAll("progress, input:checked"))) {
        if (!isVisible(element)) {
          continue;
        }

        const style = window.getComputedStyle(element);
        const chain = backgroundChain(element);
        const parent = element.parentElement;
        const outside = parent ? backgroundChain(parent) : chain;

        probes.push({
          selector: describe(element),
          text: textOf(element),
          kind: "accent",
          insideLayers: chain.layers,
          outsideLayers: outside.layers,
          sides: [],
          color: style.accentColor,
          rule: null,
        });
      }

      return { probes };
    },
    { stateRules: STATE_RULES },
  );

  const violations: StateViolation[] = [];
  const stateProbes = scan.probes.filter((probe) => probe.kind === "state-border");

  for (const probe of stateProbes) {
    const inside = stackBackgrounds(probe.insideLayers);
    const outside = stackBackgrounds(probe.outsideLayers);

    for (const side of probe.sides) {
      const color = parseCssColor(side.color);

      if (!color || color.alpha === 0) {
        continue;
      }

      const onInside = contrastRatio(color, inside);
      const onOutside = contrastRatio(color, outside);
      const ratio = Math.min(onInside, onOutside);

      if (ratio + 0.0001 < 3) {
        violations.push({
          label,
          selector: probe.selector,
          text: probe.text,
          reason: "low-contrast",
          side: side.side,
          ratio,
          foreground: side.color,
          background: formatColor(onInside <= onOutside ? inside : outside),
        });
      }
    }
  }

  for (const probe of scan.probes.filter((entry) => entry.kind === "accent")) {
    const color = probe.color ? parseCssColor(probe.color) : null;
    const inside = stackBackgrounds(probe.insideLayers);
    const outside = stackBackgrounds(probe.outsideLayers);
    const ratio = color ? Math.min(contrastRatio(color, inside), contrastRatio(color, outside)) : 0;

    if (ratio + 0.0001 < 3) {
      violations.push({
        label,
        selector: probe.selector,
        text: probe.text,
        reason: color ? "low-contrast" : "missing-indicator",
        ...(color
          ? {
              ratio,
              foreground: probe.color,
              background: formatColor(ratio === contrastRatio(color, inside) ? inside : outside),
            }
          : {}),
      });
    }
  }

  return {
    label,
    checked: scan.probes.length,
    selectors: [...new Set(scan.probes.map((probe) => probe.selector))],
    matchedRules: [
      ...new Set(
        scan.probes.map((probe) => probe.rule).filter((rule): rule is string => rule !== null),
      ),
    ],
    violations,
  };
}

export function describeFocusViolations(violations: readonly FocusViolation[]): string {
  return violations
    .map((violation) => {
      const detail =
        violation.reason === "low-contrast" && violation.ratio !== undefined
          ? `${violation.ratio.toFixed(2)}:1, needs 3:1; ${violation.foreground} on ${violation.background}`
          : "no focus indicator found";

      return `[${violation.label}] focus ${detail} at ${violation.selector} ("${violation.text}")`;
    })
    .join("\n");
}

export function describeStateViolations(violations: readonly StateViolation[]): string {
  return violations
    .map((violation) => {
      const detail =
        violation.reason === "low-contrast" && violation.ratio !== undefined
          ? `${violation.ratio.toFixed(2)}:1, needs 3:1; ${violation.foreground} on ${violation.background}`
          : "no state indicator found";

      const side = violation.side ? ` ${violation.side}` : "";

      return `[${violation.label}] state${side} ${detail} at ${violation.selector} ("${violation.text}")`;
    })
    .join("\n");
}

export function describeTextEntryBoundaryViolations(
  violations: readonly TextEntryBoundaryViolation[],
): string {
  return violations
    .map((violation) => {
      const detail =
        violation.side === "fill"
          ? `fill ${violation.ratio.toFixed(2)}:1, needs 3:1 against ${violation.background}`
          : `border-${violation.side} ${violation.ratio.toFixed(2)}:1, needs 3:1; ${violation.foreground} on ${violation.background}`;

      return `[${violation.label}] input boundary ${detail} at ${violation.selector} ("${violation.text}")`;
    })
    .join("\n");
}
