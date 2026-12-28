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

const SNAP: Record<PowerId, { base: number; bright: number }> = {
  babylon: { base: 392, bright: 0.72 },
  medo: { base: 740, bright: 1.2 },
  greece: { base: 494, bright: 0.86 },
  rome: { base: 294, bright: 1.35 },
  anglo: { base: 220, bright: 0.48 },
};

function snap(base: number, bright: number, gain: number) {
  const audio = context();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume().catch(() => {});
  try {
    const now = audio.currentTime;
    const dur = 0.07;
    const buffer = audio.createBuffer(1, Math.max(1, Math.floor(audio.sampleRate * dur)), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
    }
    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    const band = audio.createBiquadFilter();
    band.type = "highpass";
    band.frequency.value = base * 3;
    const tick = audio.createGain();
    tick.gain.setValueAtTime(gain * 0.55, now);
    tick.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    noise.connect(band);
    band.connect(tick);
    tick.connect(audio.destination);
    noise.start(now);
    noise.stop(now + dur);

    [1, 2.41, 5.17, 8.86].forEach((ratio, index) => {
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base * ratio, now);
      const level = gain * bright * (0.42 / (index + 1));
      amp.gain.setValueAtTime(Math.max(0.0002, level), now);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.1 + index * 0.018);
      osc.connect(amp);
      amp.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    });
  } catch {
    /* Ignore a device that refuses to play. */
  }
}

export function sfxMetal(id: PowerId, correct: boolean): void {
  const profile = SNAP[id];
  const bright = correct ? profile.bright : profile.bright * 0.8;
  snap(profile.base, bright, correct ? 0.05 : 0.032);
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

export function sfxPing(): void {
  tone(784, 0.09, "sine", 0.05);
  tone(1174.66, 0.16, "sine", 0.042, 0.06);
  tone(1568, 0.18, "triangle", 0.028, 0.12);
}

export function sfxBuzz(): void {
  tone(164, 0.09, "square", 0.03, 0, 110);
  tone(98, 0.12, "sawtooth", 0.02, 0.03);
}
