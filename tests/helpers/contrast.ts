/**
 * Contrast math shared by the unit token checks and the browser audit.
 *
 * Values are RGBA with 0-255 channels and a 0-1 alpha, matching computed CSS
 * colours. Ratios follow WCAG 2.x relative luminance.
 */
export type Rgba = Readonly<{ red: number; green: number; blue: number; alpha: number }>;

const NAMED_COLORS: Readonly<Record<string, string>> = {
  black: "#000000",
  transparent: "#00000000",
  white: "#ffffff",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function channel(value: string): number {
  const trimmed = value.trim();

  if (trimmed.endsWith("%")) {
    return clamp((Number.parseFloat(trimmed) / 100) * 255, 0, 255);
  }

  return clamp(Number.parseFloat(trimmed), 0, 255);
}

function alpha(value: string | undefined): number {
  if (value === undefined) {
    return 1;
  }

  const trimmed = value.trim();

  if (trimmed.endsWith("%")) {
    return clamp(Number.parseFloat(trimmed) / 100, 0, 1);
  }

  return clamp(Number.parseFloat(trimmed), 0, 1);
}

function hexToRgba(hex: string): Rgba | null {
  const raw = hex.slice(1);

  if (![3, 4, 6, 8].includes(raw.length) || !/^[0-9a-f]+$/i.test(raw)) {
    return null;
  }

  const expanded =
    raw.length <= 4
      ? raw
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : raw;

  return {
    red: Number.parseInt(expanded.slice(0, 2), 16),
    green: Number.parseInt(expanded.slice(2, 4), 16),
    blue: Number.parseInt(expanded.slice(4, 6), 16),
    alpha: expanded.length === 8 ? Number.parseInt(expanded.slice(6, 8), 16) / 255 : 1,
  };
}

/**
 * Parses the colour forms returned by getComputedStyle (rgb/rgba, modern
 * space-separated rgb, color(srgb ...)) plus hex values from stylesheets.
 */
export function parseCssColor(value: string): Rgba | null {
  const input = value.trim().toLowerCase();
  const named = NAMED_COLORS[input];

  if (named) {
    return parseCssColor(named);
  }

  if (input.startsWith("#")) {
    return hexToRgba(input);
  }

  const rgb = input.match(/^rgba?\((.+)\)$/);

  if (rgb) {
    const body = rgb[1]!.replace(/\s*\/\s*/, " ");
    const parts = body.split(/[\s,]+/).filter(Boolean);

    if (parts.length < 3) {
      return null;
    }

    return {
      red: channel(parts[0]!),
      green: channel(parts[1]!),
      blue: channel(parts[2]!),
      alpha: alpha(parts[3]),
    };
  }

  const srgb = input.match(/^color\(srgb\s+(.+)\)$/);

  if (srgb) {
    const body = srgb[1]!.replace(/\s*\/\s*/, " ");
    const parts = body.split(/[\s,]+/).filter(Boolean);

    if (parts.length < 3) {
      return null;
    }

    const component = (part: string) =>
      part.endsWith("%") ? (Number.parseFloat(part) / 100) * 255 : Number.parseFloat(part) * 255;

    return {
      red: clamp(component(parts[0]!), 0, 255),
      green: clamp(component(parts[1]!), 0, 255),
      blue: clamp(component(parts[2]!), 0, 255),
      alpha: alpha(parts[3]),
    };
  }

  return null;
}

/** Places a translucent source colour over an opaque destination. */
export function compositeOver(source: Rgba, destination: Rgba): Rgba {
  const alphaOut = source.alpha + destination.alpha * (1 - source.alpha);

  if (alphaOut === 0) {
    return { red: 0, green: 0, blue: 0, alpha: 0 };
  }

  const mix = (front: number, back: number) =>
    (front * source.alpha + back * destination.alpha * (1 - source.alpha)) / alphaOut;

  return {
    red: mix(source.red, destination.red),
    green: mix(source.green, destination.green),
    blue: mix(source.blue, destination.blue),
    alpha: alphaOut,
  };
}

function linear(channelValue: number): number {
  const value = channelValue / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance; translucent colours are ignored (callers composite first). */
export function relativeLuminance(color: Rgba): number {
  return 0.2126 * linear(color.red) + 0.7152 * linear(color.green) + 0.0722 * linear(color.blue);
}

/**
 * Contrast of a foreground colour over an opaque background. A translucent
 * foreground is composited over the background first.
 */
export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const solidBackground =
    background.alpha === 1
      ? background
      : compositeOver(background, {
          red: 255,
          green: 255,
          blue: 255,
          alpha: 1,
        });
  const solidForeground =
    foreground.alpha === 1 ? foreground : compositeOver(foreground, solidBackground);
  const first = relativeLuminance(solidForeground);
  const second = relativeLuminance(solidBackground);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Composites a background layer chain into one opaque colour. The layers are
 * ordered element first, ancestors later (the order the browser probe collects
 * them), and the browser's default white canvas is the base.
 */
export function stackBackgrounds(layers: readonly string[]): Rgba {
  let result = parseCssColor("#ffffff")!;

  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = parseCssColor(layers[index]!);

    if (layer) {
      result = compositeOver(layer, result);
    }
  }

  return result;
}

export function contrastRatioBetween(foreground: string, background: string): number {
  const front = parseCssColor(foreground);
  const back = parseCssColor(background);

  if (!front || !back) {
    throw new Error(`Unparseable contrast colour: ${foreground} over ${background}`);
  }

  return contrastRatio(front, back);
}

/** WCAG large text: 18pt (24px) or 14pt (18.66px) bold. */
export function requiredTextContrast(fontSizePx: number, fontWeight: number): number {
  const large = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
  return large ? 3 : 4.5;
}
