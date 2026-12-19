import type { PowerId } from "@/game/powers";

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  try {
    const audio = context();
    if (audio && audio.state === "suspended") void audio.resume().catch(() => {});
  } catch {
    /* Sound is optional. A blocked audio device must not stop the march. */
  }
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  at = 0,
  slideTo?: number,
) {
  const audio = context();
  if (!audio) return;
  try {
    const start = audio.currentTime + at;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), start + dur);
    }
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  } catch {
    /* Ignore a device that refuses to play. */
  }
}

const METAL_NOTE: Record<PowerId, number> = {
  babylon: 523.25,
  medo: 587.33,
  greece: 659.25,
  rome: 783.99,
  anglo: 880,
};

export function sfxMetal(id: PowerId, correct: boolean): void {
  if (!correct) {
    tone(146, 0.08, "triangle", 0.04, 0, 88);
    return;
  }
  tone(METAL_NOTE[id], 0.18, "sine", 0.04);
}

export function sfxMarch(): void {
  tone(523.25, 0.16, "sine", 0.03, 0.16);
  tone(659.25, 0.16, "sine", 0.028, 0.28);
  tone(783.99, 0.2, "sine", 0.026, 0.4);
  tone(1046.5, 0.32, "triangle", 0.03, 0.54);
}

export function sfxTick(): void {
  tone(920, 0.035, "square", 0.018);
}

export function sfxCut(): void {
  tone(196, 0.28, "sawtooth", 0.025, 0, 70);
  tone(90, 0.42, "sine", 0.05);
}

export function sfxImpact(win: boolean): void {
  if (win) {
    tone(130, 0.5, "sine", 0.08, 0, 48);
    tone(392, 0.32, "triangle", 0.045, 0.06);
    tone(620, 0.4, "sine", 0.035, 0.14);
    tone(880, 0.55, "triangle", 0.028, 0.22);
    return;
  }
  tone(98, 0.4, "sine", 0.06, 0, 52);
  tone(64, 0.45, "triangle", 0.04, 0.06);
}
