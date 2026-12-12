interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const DEFAULT_FALLBACK_COLOR: RgbaColor = { r: 10, g: 79, b: 107, a: 1 };

/**
 * Parses common hex and rgb/rgba CSS color strings into normalized RGBA channels.
 */
function parseColor(input: string): RgbaColor | null {
  const color = input.trim();

  if (color.startsWith('#')) {
    const hex = color.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    return null;
  }

  const rgbMatch = color.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
  );
  if (rgbMatch) {
    const r = clampByte(Number(rgbMatch[1]));
    const g = clampByte(Number(rgbMatch[2]));
    const b = clampByte(Number(rgbMatch[3]));
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      a = rgbMatch[4].endsWith('%')
        ? clamp01(parseFloat(rgbMatch[4]) / 100)
        : clamp01(Number(rgbMatch[4]));
    }
    if ([r, g, b, a].some(Number.isNaN)) return null;
    return { r, g, b, a };
  }

  return null;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function formatRgba(c: RgbaColor): string {
  const alpha = Math.round(clamp01(c.a) * 1000) / 1000;
  return `rgba(${clampByte(c.r)}, ${clampByte(c.g)}, ${clampByte(c.b)}, ${alpha})`;
}

function lerpRgba(a: RgbaColor, b: RgbaColor, t: number): RgbaColor {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    a: a.a + (b.a - a.a) * t,
  };
}

export interface LayerFillColors {
  /** Translucent luminous crest edge tone. */
  crest: string;
  /** Bright aqua/light subsurface scattering band just beneath the crest. */
  subsurface: string;
  /** Rich mid-water body tone. */
  mid: string;
  /** Deep abyssal base tone. */
  deep: string;
  /** Specular glint tint for crest highlights. */
  glint: string;
}

/**
 * Maps an arbitrary palette of CSS colors to an exact number of back-to-front wave layers,
 * producing multi-stop oceanic shading (translucent crest lip -> subsurface scattering ->
 * mid-body -> deep abyssal base) for realistic 3D water depth.
 */
export function resolveLayerPalette(
  colors: string[],
  layerCount: number
): LayerFillColors[] {
  const safeColors = colors.length > 0 ? colors : ['#07314a', '#26a6a6'];
  const parsed = safeColors.map((c) => ({ raw: c, rgba: parseColor(c) }));
  const result: LayerFillColors[] = [];

  for (let i = 0; i < layerCount; i++) {
    const t = layerCount === 1 ? 1 : i / (layerCount - 1);
    const scaled = t * (parsed.length - 1);
    const lowIdx = Math.floor(scaled);
    const highIdx = Math.min(parsed.length - 1, lowIdx + 1);
    const localT = scaled - lowIdx;

    const low = parsed[lowIdx];
    const high = parsed[highIdx];

    if (low.rgba && high.rgba) {
      const mixed = lerpRgba(low.rgba, high.rgba, localT);
      // Back layers sit slightly softer & hazier; front layers have stronger contrast and translucency
      const crestAlpha = mixed.a * (0.68 + t * 0.18);

      const crestColor: RgbaColor = {
        r: Math.min(255, mixed.r + 24 + t * 28),
        g: Math.min(255, mixed.g + 42 + t * 38),
        b: Math.min(255, mixed.b + 40 + t * 32),
        a: crestAlpha,
      };

      const subsurfaceColor: RgbaColor = {
        r: Math.min(255, mixed.r + 10 + t * 18),
        g: Math.min(255, mixed.g + 26 + t * 26),
        b: Math.min(255, mixed.b + 24 + t * 20),
        a: mixed.a * (0.8 + t * 0.12),
      };

      const midColor: RgbaColor = {
        r: mixed.r * (0.86 + t * 0.08),
        g: mixed.g * (0.88 + t * 0.08),
        b: mixed.b * (0.92 + t * 0.06),
        a: Math.min(1, mixed.a * (0.9 + t * 0.08)),
      };

      const deepColor: RgbaColor = {
        r: mixed.r * 0.42,
        g: mixed.g * 0.5,
        b: mixed.b * 0.62,
        a: Math.min(1, mixed.a * (0.94 + t * 0.05)),
      };

      const glintColor: RgbaColor = {
        r: Math.min(255, mixed.r + 125),
        g: Math.min(255, mixed.g + 135),
        b: Math.min(255, mixed.b + 125),
        a: 0.35 + t * 0.35,
      };

      result.push({
        crest: formatRgba(crestColor),
        subsurface: formatRgba(subsurfaceColor),
        mid: formatRgba(midColor),
        deep: formatRgba(deepColor),
        glint: formatRgba(glintColor),
      });
    } else {
      const chosen = localT < 0.5 ? low.raw : high.raw;
      const fallback = formatRgba(DEFAULT_FALLBACK_COLOR);
      const color = chosen || fallback;
      result.push({
        crest: color,
        subsurface: color,
        mid: color,
        deep: color,
        glint: 'rgba(225, 248, 255, 0.45)',
      });
    }
  }

  return result;
}
