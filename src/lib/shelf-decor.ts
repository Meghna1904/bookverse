// Miniature shelf objects: catalogue, placement maths and local storage.
// Positions are shelf-relative fractions (0..1 of the shelf interior width) so an
// arrangement survives any screen size or column count.

export type DecorKind =
  | "pot" | "vase" | "candle" | "lamp" | "photo" | "mug" | "minibook"
  | "e30" | "nsx" | "cat" | "hourglass" | "globe" | "turntable"
  | "figurines" | "bookends" | "pressed" | "letters";

export type DecorItem = {
  id: string;
  kind: DecorKind;
  /** Left edge as a fraction of the shelf width. */
  x: number;
  /** Width in pixels at the desktop scale. */
  size: number;
  /** Supported colour variant. */
  tone: string;
  lit?: boolean;
  /** Caption stored on a framed photograph. */
  memory?: string;
};

export type DecorMap = Record<string, DecorItem[]>;

export const MIN_SIZE = 26;
export const MAX_SIZE = 74;

type CatalogEntry = {
  kind: DecorKind;
  label: string;
  size: number;
  tones: string[];
  toneNames: string[];
  /** Objects that stand above the shelf surface, in shelf units (height / width). */
  ratio: number;
  blurb: string;
};

export const DECOR_CATALOGUE: CatalogEntry[] = [
  { kind: "pot", label: "Terracotta pot", size: 40, tones: ["#a75f3d", "#b9857b", "#8b5a3c"], toneNames: ["Terracotta", "Rose clay", "Brown"], ratio: 1.1, blurb: "Scented geranium, leaves that sway." },
  { kind: "vase", label: "Glass vase", size: 34, tones: ["#cfe0e4", "#e7d4e6", "#dfe6cf"], toneNames: ["Clear", "Lilac glass", "Green glass"], ratio: 1.35, blurb: "Three stems of dried chamomile." },
  { kind: "candle", label: "Amber candle", size: 32, tones: ["#c98a3e", "#e3cba8", "#9a6b3f"], toneNames: ["Amber", "Cream", "Smoke"], ratio: 1.25, blurb: "Click to light or blow it out." },
  { kind: "lamp", label: "Reading lamp", size: 46, tones: ["#3f4a3c", "#7b5a3a", "#2f3339"], toneNames: ["Olive", "Brass", "Ink"], ratio: 1.55, blurb: "Click to switch the reading light." },
  { kind: "photo", label: "Framed photo", size: 38, tones: ["#8b6844", "#3a3733", "#a9906b"], toneNames: ["Walnut", "Ebony", "Oak"], ratio: 1.2, blurb: "One shared memory, framed." },
  { kind: "mug", label: "Ceramic mug", size: 28, tones: ["#efe6d6", "#7d8b69", "#31413f"], toneNames: ["Cream", "Sage", "Deep green"], ratio: 1.05, blurb: "Still warm." },
  { kind: "minibook", label: "Open book", size: 44, tones: ["#efe0c2", "#e6d3ae", "#f3ead7"], toneNames: ["Cream", "Aged", "Ivory"], ratio: 0.7, blurb: "Click to turn a page." },
  { kind: "e30", label: "BMW E30 M3", size: 62, tones: ["#f2f0ea", "#23252a"], toneNames: ["Alpine white", "Diamond black"], ratio: 0.62, blurb: "Click to roll it forward." },
  { kind: "nsx", label: "Honda NSX", size: 62, tones: ["#b32f2a", "#c8503c"], toneNames: ["Formula red", "Terracotta red"], ratio: 0.56, blurb: "Click to roll it forward." },
  { kind: "cat", label: "Sleeping cat", size: 46, tones: ["#c99e6a", "#8f8b86", "#3a3733"], toneNames: ["Ginger", "Grey", "Black"], ratio: 0.72, blurb: "Stretches, flicks its tail, settles again." },
  { kind: "hourglass", label: "Vintage hourglass", size: 30, tones: ["#8b6844", "#c9a06a"], toneNames: ["Walnut", "Oak"], ratio: 1.5, blurb: "A quiet measure of reading time." },
  { kind: "globe", label: "Miniature globe", size: 36, tones: ["#8b6844", "#2f3339"], toneNames: ["Brass", "Ink"], ratio: 1.2, blurb: "All the places a book can take you." },
  { kind: "turntable", label: "Record player", size: 54, tones: ["#6e4b2f", "#313339", "#b9857b"], toneNames: ["Walnut", "Ink", "Dusty rose"], ratio: 0.95, blurb: "Click to drop the needle." },
  { kind: "figurines", label: "Little figurines", size: 30, tones: ["#a75f3d", "#7d8b69"], toneNames: ["Clay", "Moss"], ratio: 1.25, blurb: "Two small readers from another book." },
  { kind: "bookends", label: "Bookends", size: 30, tones: ["#7d8b69", "#a75f3d", "#313339"], toneNames: ["Sage", "Clay", "Ink"], ratio: 0.9, blurb: "Holds the last spine upright." },
  { kind: "pressed", label: "Pressed flowers", size: 34, tones: ["#c9a06a", "#b9857b"], toneNames: ["Ochre", "Rose"], ratio: 1.15, blurb: "Summer, flattened between two pages." },
  { kind: "letters", label: "Tiny letters", size: 32, tones: ["#efe0c2", "#e3cba8"], toneNames: ["Cream", "Aged"], ratio: 0.55, blurb: "Notes left on the shelf." },
];

export const decorEntry = (kind: DecorKind) => DECOR_CATALOGUE.find((entry) => entry.kind === kind) ?? DECOR_CATALOGUE[0];

export const decorLabel = (kind: DecorKind) => decorEntry(kind).label;

const STORAGE_KEY = "bookverse-shelf-decor-v1";

let counter = 0;
export function decorId(kind: DecorKind) {
  counter += 1;
  return `${kind}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export function makeDecor(kind: DecorKind, x = 0.5, tone?: string): DecorItem {
  const entry = decorEntry(kind);
  return { id: decorId(kind), kind, x, size: entry.size, tone: tone ?? entry.tones[0] };
}

export function clampDecorX(x: number, width: number, size: number) {
  if (width <= 0) return Math.min(0.98, Math.max(0, x));
  const margin = 0.012;
  const max = Math.max(margin, 1 - size / width - margin);
  return Math.min(max, Math.max(margin, x));
}

/** Nearest free slot for an object of `size` px, avoiding the given occupied spans. */
export function freeX(desired: number, width: number, size: number, occupied: Array<[number, number]>) {
  if (width <= 0) return clampDecorX(desired, width, size);
  const step = 4;
  const minLeft = width * 0.012;
  const maxLeft = Math.max(minLeft, width - size - width * 0.012);
  const start = Math.min(maxLeft, Math.max(minLeft, desired * width));
  const fits = (left: number) => occupied.every(([a, b]) => left + size + 2 <= a || left >= b + 2);
  if (fits(start)) return start / width;
  for (let offset = step; offset <= width; offset += step) {
    const right = start + offset;
    if (right <= maxLeft && fits(right)) return right / width;
    const left = start - offset;
    if (left >= minLeft && fits(left)) return left / width;
  }
  return start / width;
}

export function readDecorLocal(): DecorMap {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const result: DecorMap = {};
    for (const [reader, value] of Object.entries(raw as Record<string, unknown>)) {
      if (!Array.isArray(value)) continue;
      result[reader] = value.filter(isDecorItem);
    }
    return result;
  } catch {
    return {};
  }
}

export function saveDecorLocal(map: DecorMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* The arrangement still works for this visit when storage is blocked. */
  }
}

function isDecorItem(value: unknown): value is DecorItem {
  if (!value || typeof value !== "object") return false;
  const item = value as DecorItem;
  return typeof item.id === "string" && typeof item.x === "number" &&
    DECOR_CATALOGUE.some((entry) => entry.kind === item.kind);
}

export function normalizeDecor(map: DecorMap): DecorMap {
  const result: DecorMap = {};
  for (const [reader, items] of Object.entries(map)) {
    result[reader] = items.map((item) => ({
      ...item,
      x: Number.isFinite(item.x) ? Math.min(1, Math.max(0, item.x)) : 0.5,
      size: Math.min(MAX_SIZE, Math.max(MIN_SIZE, Number(item.size) || decorEntry(item.kind).size)),
      tone: typeof item.tone === "string" ? item.tone : decorEntry(item.kind).tones[0],
    }));
  }
  return result;
}
