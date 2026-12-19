export const DURATION = 75;

export const STORAGE_KEY = "immense-image-best-v1";

export const POWERS = [
  {
    id: "egypt",
    name: "Egypt",
    epithet: "Reed and river",
    metal: "Sandstone",
  },
  {
    id: "assyria",
    name: "Assyria",
    epithet: "Winged bull",
    metal: "Basalt",
  },
  {
    id: "babylon",
    name: "Babylon",
    epithet: "Lion of the gate",
    metal: "Gold",
  },
  {
    id: "medo",
    name: "Medo-Persia",
    epithet: "Ram of two horns",
    metal: "Silver",
  },
  {
    id: "greece",
    name: "Greece",
    epithet: "The he-goat",
    metal: "Copper",
  },
  {
    id: "rome",
    name: "Rome",
    epithet: "Iron eagle",
    metal: "Iron",
  },
  {
    id: "anglo",
    name: "Anglo-America",
    epithet: "Lion and eagle",
    metal: "Iron and clay",
  },
] as const;

export type PowerId = (typeof POWERS)[number]["id"];

export const PARTS = [
  { part: "Crown", roman: "I", top: 0, height: 0.17 },
  { part: "Brow", roman: "II", top: 0.17, height: 0.1 },
  { part: "Breast", roman: "III", top: 0.27, height: 0.15 },
  { part: "Waist", roman: "IV", top: 0.42, height: 0.1 },
  { part: "Thigh", roman: "V", top: 0.52, height: 0.18 },
  { part: "Shin", roman: "VI", top: 0.7, height: 0.2 },
  { part: "Feet", roman: "VII", top: 0.9, height: 0.1 },
] as const;

const METAL_CLASS: Record<PowerId, string> = {
  egypt: "metal-egypt",
  assyria: "metal-assyria",
  babylon: "metal-babylon",
  medo: "metal-medo",
  greece: "metal-greece",
  rome: "metal-rome",
  anglo: "metal-anglo",
};

export function metalClass(id: PowerId): string {
  return METAL_CLASS[id];
}

export function powerById(id: PowerId) {
  const found = POWERS.find((power) => power.id === id);
  if (!found) throw new Error(`Unknown power ${id}`);
  return found;
}

export function emptySlots(): (PowerId | null)[] {
  return [null, null, null, null, null, null, null];
}

export function shufflePowers(rng: () => number = Math.random): PowerId[] {
  const ids = POWERS.map((power) => power.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = ids[i]!;
    ids[i] = ids[j]!;
    ids[j] = swap;
  }
  const same = ids.every((id, index) => id === POWERS[index]!.id);
  if (same) {
    const swap = ids[0]!;
    ids[0] = ids[1]!;
    ids[1] = swap;
  }
  return ids;
}

export function isCorrectOrder(slots: readonly (PowerId | null)[]): boolean {
  return POWERS.every((power, index) => slots[index] === power.id);
}

export function placeOnImage(
  slots: readonly (PowerId | null)[],
  id: PowerId,
  index: number,
): (PowerId | null)[] {
  if (index < 0 || index >= slots.length) return [...slots];
  const next = slots.slice();
  const from = next.indexOf(id);
  if (from === index) return next;
  const occupant = next[index] ?? null;
  if (from >= 0) next[from] = occupant;
  next[index] = id;
  return next;
}

export function liftFromImage(
  slots: readonly (PowerId | null)[],
  id: PowerId,
): (PowerId | null)[] {
  const from = slots.indexOf(id);
  if (from < 0) return [...slots];
  const next = slots.slice();
  next[from] = null;
  return next;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function formatElapsed(seconds: number): string {
  return `${Math.max(0, seconds).toFixed(1)}s`;
}
