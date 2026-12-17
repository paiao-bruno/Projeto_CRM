/**
 * Paleta oficial de visualização de dados (Web+).
 * Isolada dos tokens institucionais (--vx-*) e das cores semânticas.
 */
export const DATA_VISUALIZATION_PALETTE = [
  "#FAC70F",
  "#EA890B",
  "#E43111",
  "#F91018",
  "#EB0A6F",
  "#AD0BAD",
  "#4609C1",
] as const;

export type DataVisualizationColor = (typeof DATA_VISUALIZATION_PALETTE)[number];

export const GROWTH_HORIZON_COLORS = {
  weekly: DATA_VISUALIZATION_PALETTE[0],
  biweekly: DATA_VISUALIZATION_PALETTE[1],
  monthly: DATA_VISUALIZATION_PALETTE[2],
  quarterly: DATA_VISUALIZATION_PALETTE[3],
  semiannual: DATA_VISUALIZATION_PALETTE[4],
  annual: DATA_VISUALIZATION_PALETTE[5],
} as const;

export const BASE_EVOLUTION_SERIES_COLORS = {
  realized: DATA_VISUALIZATION_PALETTE[0],
  target: DATA_VISUALIZATION_PALETTE[6],
} as const;

export type DataVizTones = {
  base: string;
  highlight: string;
  light: string;
  mid: string;
  midShadow: string;
  deepShadow: string;
  edgeHighlight: string;
  neonCore: string;
  neonGlow: string;
  ambientTint: string;
};

function clampByte(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function parseHex(hex: string) {
  const normalized = hex.replace("#", "");
  const n = Number.parseInt(normalized.length === 3 ? normalized.replace(/./g, (c) => c + c) : normalized, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((channel) => clampByte(channel).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

export function mixHex(hex: string, other: string, otherAmount: number) {
  const a = parseHex(hex);
  const b = parseHex(other);
  const t = Math.max(0, Math.min(1, otherAmount));
  return toHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

export function hexToRgba(hex: string, alpha: number) {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function dataVizTones(base: string): DataVizTones {
  return {
    base,
    highlight: mixHex(base, "#FFFFFF", 0.18),
    light: mixHex(base, "#FFFFFF", 0.1),
    mid: mixHex(base, "#000000", 0.08),
    midShadow: mixHex(base, "#000000", 0.18),
    deepShadow: mixHex(base, "#000000", 0.28),
    edgeHighlight: mixHex(base, "#FFFFFF", 0.32),
    neonCore: mixHex(base, "#FFFFFF", 0.22),
    neonGlow: hexToRgba(base, 0.16),
    ambientTint: hexToRgba(base, 0.07),
  };
}

/** Índice sequencial; a partir da 8.ª categoria deriva variações das sete cores-base. */
export function dataVizColorAt(index: number): string {
  const palette = DATA_VISUALIZATION_PALETTE;
  if (index < palette.length) return palette[index];
  const cycle = Math.floor(index / palette.length);
  const base = palette[index % palette.length];
  const amount = Math.min(0.36, 0.12 * cycle);
  return cycle % 2 === 1 ? mixHex(base, "#FFFFFF", amount) : mixHex(base, "#000000", amount);
}

/** Cor estável por identificador (campanhas), sempre dentro da paleta oficial. */
export function dataVizStableColor(id: string): string {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  return DATA_VISUALIZATION_PALETTE[hash % DATA_VISUALIZATION_PALETTE.length];
}

export function growthHorizonColor(kind: string): string {
  if (kind in GROWTH_HORIZON_COLORS) {
    return GROWTH_HORIZON_COLORS[kind as keyof typeof GROWTH_HORIZON_COLORS];
  }
  return DATA_VISUALIZATION_PALETTE[6];
}
