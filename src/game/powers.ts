export const DURATION = 75;

export const STORAGE_KEY = "immense-image-best-v2";

export const POWERS = [
  {
    id: "babylon",
    name: "Babylon",
    epithet: "Head of gold",
    metal: "Gold",
  },
  {
    id: "medo",
    name: "Medo-Persia",
    epithet: "Breast and arms of silver",
    metal: "Silver",
  },
  {
    id: "greece",
    name: "Greece",
    epithet: "Belly and thighs of copper",
    metal: "Copper",
  },
  {
    id: "rome",
    name: "Rome",
    epithet: "Legs of iron",
    metal: "Iron",
  },
  {
    id: "anglo",
    name: "Anglo-America",
    epithet: "Feet of iron and clay",
    metal: "Iron and clay",
  },
] as const;

export type PowerId = (typeof POWERS)[number]["id"];

export const PARTS = [
  { part: "Head", top: 0, height: 0.27 },
  { part: "Breast and arms", top: 0.27, height: 0.18 },
  { part: "Belly and thighs", top: 0.45, height: 0.25 },
  { part: "Legs", top: 0.7, height: 0.2 },
  { part: "Feet", top: 0.9, height: 0.1 },
] as const;

const METAL_CLASS: Record<PowerId, string> = {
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

export type MarchMode = "kingdoms" | "metals" | "practice";

export function chipLabel(id: PowerId, mode: MarchMode): string {
  const power = powerById(id);
  return mode === "metals" ? power.metal : power.name;
}

export function emptySlots(): (PowerId | null)[] {
  return POWERS.map(() => null);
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
