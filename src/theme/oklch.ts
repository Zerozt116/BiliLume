import { normalizeHex } from '../stores/settings-schema';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface OklchColor {
  l: number;
  c: number;
  h: number;
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex) ?? '#FB7299';
  const n = parseInt(normalized.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toByte = (v: number) =>
    Math.min(255, Math.max(0, Math.round(v)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function srgbToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(linear: number): number {
  const clamped = Math.min(1, Math.max(0, linear));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

/**
 * Björn Ottosson standard sRGB -> Oklab -> OKLCH conversion.
 */
export function rgbToOklch(r: number, g: number, b: number): OklchColor {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + b_ * b_);
  let H = (Math.atan2(b_, a) * 180) / Math.PI;
  if (H < 0) H += 360;

  return { l: L, c: C, h: C < 1e-6 ? 0 : H };
}

function oklchToLinearRgbRaw(L: number, C: number, H: number): [number, number, number] {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [lr, lg, lb];
}

function inGamut([r, g, b]: [number, number, number]): boolean {
  const eps = 1e-4;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * Gamut-mapped OKLCH -> sRGB conversion (binary-searches chroma if outside sRGB gamut
 * so lightness and hue are preserved cleanly).
 */
export function oklchToRgb(L: number, C: number, H: number): RgbColor {
  const clampedL = Math.min(1, Math.max(0, L));
  const raw = oklchToLinearRgbRaw(clampedL, Math.max(0, C), H);
  if (inGamut(raw)) {
    return {
      r: linearToSrgb(raw[0]),
      g: linearToSrgb(raw[1]),
      b: linearToSrgb(raw[2]),
    };
  }

  let lo = 0;
  let hi = Math.max(0, C);
  let best = oklchToLinearRgbRaw(clampedL, 0, H);
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToLinearRgbRaw(clampedL, mid, H);
    if (inGamut(candidate)) {
      best = candidate;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return {
    r: linearToSrgb(best[0]),
    g: linearToSrgb(best[1]),
    b: linearToSrgb(best[2]),
  };
}

export function oklchToHex(L: number, C: number, H: number): string {
  return rgbToHex(oklchToRgb(L, C, H));
}

export function relativeLuminance({ r, g, b }: RgbColor): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function wcagContrastRatio(a: RgbColor, b: RgbColor): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

const WHITE_RGB: RgbColor = { r: 255, g: 255, b: 255 };
const DARK_FG_RGB: RgbColor = { r: 17, g: 19, b: 24 };

export const WHITE_FIRST_MIN_CONTRAST = 2.5;

export function pickReadableForeground(bgRgb: RgbColor): '#FFFFFF' | '#111318' {
  const whiteContrast = wcagContrastRatio(bgRgb, WHITE_RGB);
  const darkContrast = wcagContrastRatio(bgRgb, DARK_FG_RGB);
  const oklch = rgbToOklch(bgRgb.r, bgRgb.g, bgRgb.b);

  if (
    whiteContrast >= WHITE_FIRST_MIN_CONTRAST &&
    !(oklch.l >= 0.74 && oklch.h >= 65 && oklch.h <= 135)
  ) {
    return '#FFFFFF';
  }
  return darkContrast > whiteContrast ? '#111318' : '#FFFFFF';
}
