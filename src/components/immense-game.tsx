import { useCallback, useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import {
  DURATION,
  PARTS,
  POWERS,
  STORAGE_KEY,
  emptySlots,
  formatClock,
  formatElapsed,
  isCorrectOrder,
  liftFromImage,
  metalClass,
  placeOnImage,
  powerById,
  chipLabel,
  shufflePowers,
  type MarchMode,
  type PowerId,
} from "@/game/powers";
import { sfxCut, sfxImpact, sfxMarch, sfxMetal, sfxTick, unlockAudio } from "@/game/audio";
import { lookup, useSetLang, useT } from "@/game/i18n";
import { NationLesson } from "@/components/nation-lesson";

type Phase = "intro" | "title" | "help" | "playing" | "reading" | "striking" | "triumph" | "fallen" | "standing";

type Strike = {
  progress: number;
  trauma: number;
  impacted: boolean;
};

type Path = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  toX: number;
  toY: number;
};

type Dust = {
  id: number;
  dx: string;
  dy: string;
  delay: string;
};

const VERSE_MS = 4000;
const CLIP = 7.8;
const ORBIT_S = 4.6;
const IMPACT_S = 5.5;
const HOLD_S = 6.2;
const WIN_IMPACT = IMPACT_S / CLIP;
const WIN_FOCUS_END = HOLD_S / CLIP;
const WIN_BREAK = HOLD_S / CLIP;
const VERSE_34 =
  "You looked on until a stone was cut out, not by hands, and it struck the image on its feet of iron and of clay and crushed them.";

const IDLE_STRIKE: Strike = { progress: 0, trauma: 0, impacted: false };

const TEXT_SCALE_KEY = "immense-text-scale";
const TEXT_STEPS = [0.85, 1, 1.15, 1.3, 1.45, 1.6] as const;

function savedTextScale(): number {
  try {
    const value = Number(localStorage.getItem(TEXT_SCALE_KEY));
    const match = TEXT_STEPS.find((step) => Math.abs(step - value) < 0.01);
    if (match) return match;
  } catch {
    /* ignore a blocked store */
  }
  return 1;
}

function applyTextScale(scale: number) {
  document.documentElement.style.fontSize = `${16 * scale}px`;
  try {
    localStorage.setItem(TEXT_SCALE_KEY, String(scale));
  } catch {
    /* ignore a blocked store */
  }
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function easeInOut(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
}

function cameraMove(progress: number): { zoom: number; lift: number } {
  if (progress < WIN_IMPACT) return { zoom: 1, lift: 0 };
  if (progress < WIN_FOCUS_END) {
    const t = easeInOut(clamp01((progress - WIN_IMPACT) / (WIN_FOCUS_END - WIN_IMPACT)));
    return { zoom: 1 + 0.55 * t, lift: -48 * t };
  }
  const t = 1 - (1 - clamp01((progress - WIN_FOCUS_END) / (1 - WIN_FOCUS_END))) ** 2;
  return { zoom: 1.55 + (1 - 1.55) * t, lift: -48 * (1 - t) };
}

function stoneAt(
  progress: number,
  path: Path,
  orbitEnd: number,
  impact: number,
): { x: number; y: number; behind: boolean } {
  const start = -Math.PI / 2;
  if (progress <= orbitEnd) {
    const angle = start + (progress / orbitEnd) * Math.PI * 2;
    return {
      x: path.cx + Math.cos(angle) * path.rx,
      y: path.cy + Math.sin(angle) * path.ry,
      behind: Math.cos(angle) < -0.05,
    };
  }
  const u = easeInOut(clamp01((progress - orbitEnd) / Math.max(0.001, impact - orbitEnd)));
  const x0 = path.cx + Math.cos(start) * path.rx;
  const y0 = path.cy + Math.sin(start) * path.ry;
  return {
    x: x0 + (path.toX - x0) * u,
    y: y0 + (path.toY - y0) * u,
    behind: false,
  };
}

function makeDust(): Dust[] {
  return Array.from({ length: 18 }, (_, id) => {
    const angle = (Math.PI * 2 * id) / 18 + Math.random() * 0.4;
    const dist = 36 + Math.random() * 70;
    return {
      id,
      dx: `${Math.cos(angle) * dist}px`,
      dy: `${Math.sin(angle) * dist - 20}px`,
      delay: `${id * 12}ms`,
    };
  });
}

export function ImmenseGame() {
  const t = useT();
  const [phase, setPhase] = useState<Phase>("intro");
  const [order, setOrder] = useState<PowerId[]>(() => POWERS.map((power) => power.id));
  const [slots, setSlots] = useState<(PowerId | null)[]>(emptySlots);
  const [selected, setSelected] = useState<PowerId | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(DURATION);
  const [hover, setHover] = useState<number | null>(null);
  const [ghost, setGhost] = useState<{ id: PowerId; x: number; y: number } | null>(null);
  const [glow, setGlow] = useState<{ x: number; y: number } | null>(null);
  const [flight, setFlight] = useState<{
    id: PowerId;
    x: number;
    y: number;
    toX: number;
    toY: number;
    key: number;
  } | null>(null);
  const [flightLive, setFlightLive] = useState(false);
  const [best, setBest] = useState<number | null>(null);
  const [mode, setMode] = useState<MarchMode>("kingdoms");
  const [hints, setHints] = useState<boolean[]>(() => POWERS.map(() => false));
  const [textScale, setTextScale] = useState(1);
  const [lastElapsed, setLastElapsed] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [strike, setStrike] = useState<Strike>(IDLE_STRIKE);
  const [path, setPath] = useState<Path | null>(null);
  const [dust, setDust] = useState<Dust[]>([]);
  const [lesson, setLesson] = useState<PowerId | null>(null);
  const [seen, setSeen] = useState<PowerId[]>([]);

  const phaseRef = useRef<Phase>("title");
  const slotsRef = useRef(slots);
  const selectedRef = useRef<PowerId | null>(null);
  const timeRef = useRef(DURATION);
  const lastShown = useRef(DURATION);
  const elapsedRef = useRef(0);
  const finishedRef = useRef(false);
  const reduceRef = useRef(false);
  const sceneRef = useRef<HTMLDivElement>(null);
  const pauseRef = useRef(false);
  const modeRef = useRef<MarchMode>("kingdoms");
  const seenRef = useRef<Set<PowerId>>(new Set());
  const feetRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{
    id: PowerId;
    originX: number;
    originY: number;
    pointerId: number;
    moved: boolean;
  } | null>(null);

  phaseRef.current = phase;
  slotsRef.current = slots;
  selectedRef.current = selected;
  modeRef.current = mode;

  useEffect(() => {
    const saved = savedTextScale();
    setTextScale(saved);
    applyTextScale(saved);
  }, []);

  const changeText = useCallback((dir: 1 | -1) => {
    setTextScale((current) => {
      const index = TEXT_STEPS.findIndex((step) => Math.abs(step - current) < 0.01);
      const at = index < 0 ? TEXT_STEPS.indexOf(1) : index;
      const next = TEXT_STEPS[Math.min(TEXT_STEPS.length - 1, Math.max(0, at + dir))] ?? current;
      applyTextScale(next);
      return next;
    });
  }, []);

  useEffect(() => {
    reduceRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { bestSeconds?: unknown };
      if (typeof parsed.bestSeconds === "number" && Number.isFinite(parsed.bestSeconds)) {
        setBest(parsed.bestSeconds);
      }
    } catch {
      /* ignore a blocked or corrupt save */
    }
  }, []);

  const finishStrike = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const win = isCorrectOrder(slotsRef.current);
    if (win) {
      const elapsed = elapsedRef.current;
      setLastElapsed(elapsed);
      setBest((current) => {
        const next = current == null || elapsed < current ? elapsed : current;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ bestSeconds: next }));
        } catch {
          /* ignore */
        }
        return next;
      });
    }
    const nextPhase: Phase = win ? "fallen" : "standing";
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  const measurePath = useCallback((): Path => {
    const scene = sceneRef.current?.getBoundingClientRect();
    const feet = feetRef.current?.getBoundingClientRect();
    const frame = sceneRef.current?.querySelector(".statue-frame")?.getBoundingClientRect();
    if (!scene || !feet || !frame) {
      return { cx: 360, cy: 280, rx: 90, ry: 220, toX: 360, toY: 480 };
    }
    const cx = frame.left + frame.width / 2 - scene.left;
    const cy = frame.top + frame.height / 2 - scene.top;
    return {
      cx,
      cy,
      rx: Math.max(36, Math.min(frame.width * 0.9 + 28, cx - 16, scene.width - cx - 16)),
      ry: Math.max(48, Math.min(frame.height * 0.46, cy - 14, scene.height - cy - 14)),
      toX: feet.left + feet.width * 0.5 - scene.left,
      toY: feet.top + feet.height * 0.78 - scene.top,
    };
  }, []);

  const beginStrike = useCallback(() => {
    if (phaseRef.current !== "playing" || pauseRef.current) return;
    const win = isCorrectOrder(slotsRef.current);
    elapsedRef.current = Math.max(0, DURATION - timeRef.current);
    finishedRef.current = false;
    setVerdict(win);
    setPath(measurePath());
    setDust([]);
    setStrike(IDLE_STRIKE);
    setGhost(null);
    setHover(null);
    setSelected(null);
    phaseRef.current = "reading";
    setPhase("reading");
    unlockAudio();
    sfxCut();
  }, [measurePath]);

  useEffect(() => {
    if (phase !== "reading") return;
    const timer = window.setTimeout(() => {
      if (phaseRef.current !== "reading") return;
      const next = isCorrectOrder(slotsRef.current) ? "triumph" : "striking";
      phaseRef.current = next;
      setPhase(next);
    }, VERSE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "playing" || mode === "practice") return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (phaseRef.current !== "playing" || pauseRef.current) {
        if (phaseRef.current !== "playing") return;
        raf = requestAnimationFrame(loop);
        return;
      }
      timeRef.current = Math.max(0, timeRef.current - dt);
      const shown = Math.ceil(timeRef.current);
      if (shown !== lastShown.current) {
        if (shown <= 10 && shown > 0 && lastShown.current > shown) sfxTick();
        lastShown.current = shown;
        setSecondsLeft(shown);
      }
      if (timeRef.current <= 0) {
        setSecondsLeft(0);
        beginStrike();
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, beginStrike, mode]);

  useEffect(() => {
    if (phase !== "striking") return;
    if (reduceRef.current) {
      setStrike({ progress: 1, trauma: 0, impacted: true });
      setDust(makeDust());
      sfxImpact(isCorrectOrder(slotsRef.current));
      const timer = window.setTimeout(() => finishStrike(), 420);
      return () => window.clearTimeout(timer);
    }

    let raf = 0;
    let last = performance.now();
    let progress = 0;
    let trauma = 0;
    let impacted = false;
    const win = isCorrectOrder(slotsRef.current);
    let local = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      trauma = Math.max(0, trauma - dt * 1.35);

      if (win) {
        local += dt;
        progress = Math.min(1, local / CLIP);
        if (!impacted && local >= IMPACT_S) {
          impacted = true;
          trauma = 1;
          setDust(makeDust());
          sfxImpact(true);
        }
        if (local >= CLIP) {
          setStrike({ progress: 1, trauma: 0, impacted: true });
          finishStrike();
          return;
        }
      } else {
        local += dt;
        progress = Math.min(1, local / 6.4);
        if (!impacted && local >= 5.5) {
          impacted = true;
          trauma = 0.55;
          setDust(makeDust());
          sfxImpact(false);
        }
        if (local >= 6.4) {
          setStrike({ progress: 1, trauma: 0, impacted: true });
          finishStrike();
          return;
        }
      }

      setStrike({ progress: Math.min(progress, 1), trauma, impacted });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, finishStrike]);

  useEffect(() => {
    if (!flight) return;
    setFlightLive(false);
    const frame = requestAnimationFrame(() => setFlightLive(true));
    const timer = window.setTimeout(() => setFlight(null), 320);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [flight]);

  useEffect(() => {
    return () => {
      endDragListeners.current();
      dragRef.current = null;
    };
  }, []);

  const endDragListeners = useRef<() => void>(() => {});

  const slotFromPoint = useCallback((clientX: number, clientY: number) => {
    const frame = sceneRef.current?.querySelector(".statue-frame");
    if (!(frame instanceof HTMLElement)) return null;
    const box = frame.getBoundingClientRect();
    if (box.width < 8 || box.height < 8) return null;
    const padX = box.width * 0.22;
    const y = (clientY - box.top) / box.height;
    if (clientX < box.left - padX || clientX > box.right + padX) return null;
    if (y < -0.04 || clientY > box.bottom + box.height * 0.1) return null;
    if (y >= 0.8) return 4;
    if (y >= 0.7) return 3;
    if (y >= 0.45) return 2;
    if (y >= 0.27) return 1;
    if (y >= -0.04) return 0;
    return null;
  }, []);

  const place = useCallback((id: PowerId, index: number, from?: { x: number; y: number }) => {
    if (phaseRef.current !== "playing" || pauseRef.current) return;
    const correct = POWERS[index]?.id === id;
    if (modeRef.current === "practice" && !correct) {
      setHints((current) => current.map((on, i) => (i === index ? true : on)));
      unlockAudio();
      sfxMetal(id, false);
      return;
    }
    const prev = slotsRef.current;
    const next = placeOnImage(prev, id, index);
    if (next.every((value, i) => value === prev[i])) return;
    setSlots(next);
    unlockAudio();
    if (modeRef.current === "practice") {
      setHints((current) => current.map((on, i) => (i === index ? false : on)));
    }
    const teach = correct && !seenRef.current.has(id);
    if (teach) {
      seenRef.current.add(id);
      setSeen((current) => (current.includes(id) ? current : [...current, id]));
      pauseRef.current = true;
    }
    const landed = () => {
      sfxMetal(id, correct);
      if (correct && isCorrectOrder(next)) sfxMarch();
      if (teach) setLesson(id);
    };
    if (reduceRef.current || !from) {
      landed();
      return;
    }
    const frame = sceneRef.current?.querySelector(".statue-frame");
    const part = PARTS[index];
    if (!(frame instanceof HTMLElement) || !part) {
      landed();
      return;
    }
    const box = frame.getBoundingClientRect();
    setFlightLive(false);
    setFlight({
      id,
      x: from.x,
      y: from.y,
      toX: box.left + box.width / 2,
      toY: box.top + box.height * (part.top + part.height / 2),
      key: performance.now(),
    });
    window.setTimeout(landed, 260);
  }, []);

  const lift = useCallback((id: PowerId) => {
    if (phaseRef.current !== "playing" || pauseRef.current) return;
    setSlots((prev) => liftFromImage(prev, id));
  }, []);

  const onPointerMove = useCallback((event: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.originX, event.clientY - drag.originY) > 8) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    setGhost({ id: drag.id, x: event.clientX, y: event.clientY });
    const under = document.elementFromPoint(event.clientX, event.clientY);
    if (under?.closest("[data-tray]")) {
      setHover(null);
      setGlow(null);
      return;
    }
    const index = slotFromPoint(event.clientX, event.clientY);
    setHover(index);
    const frame = sceneRef.current?.querySelector(".statue-frame");
    if (index == null || !(frame instanceof HTMLElement)) {
      setGlow(null);
      return;
    }
    const box = frame.getBoundingClientRect();
    setGlow({ x: event.clientX - box.left, y: event.clientY - box.top });
  }, [slotFromPoint]);

  const onPointerUp = useCallback(
    (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      endDragListeners.current();
      setGhost(null);
      setHover(null);
      setGlow(null);
      if (phaseRef.current !== "playing" || pauseRef.current) return;
      if (!drag.moved) {
        setSelected((current) => (current === drag.id ? null : drag.id));
        return;
      }
      const under = document.elementFromPoint(event.clientX, event.clientY);
      const from = { x: event.clientX, y: event.clientY };
      if (under?.closest("[data-tray]")) {
        lift(drag.id);
        setSelected(null);
        return;
      }
      const index = slotFromPoint(event.clientX, event.clientY);
      if (index != null) {
        place(drag.id, index, from);
        setSelected(null);
        return;
      }
      const slot = under?.closest("[data-slot]");
      if (slot instanceof HTMLElement && slot.dataset.slot != null) {
        place(drag.id, Number(slot.dataset.slot), from);
        setSelected(null);
      }
    },
    [lift, place, slotFromPoint],
  );

  const startDrag = useCallback(
    (event: React.PointerEvent, id: PowerId) => {
      if (phaseRef.current !== "playing" || pauseRef.current) return;
      if (event.button !== 0) return;
      dragRef.current = {
        id,
        originX: event.clientX,
        originY: event.clientY,
        pointerId: event.pointerId,
        moved: false,
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
      endDragListeners.current = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
      };
    },
    [onPointerMove, onPointerUp],
  );

  function startRound() {
    endDragListeners.current();
    dragRef.current = null;
    const nextOrder = shufflePowers();
    timeRef.current = DURATION;
    lastShown.current = DURATION;
    finishedRef.current = false;
    pauseRef.current = false;
    seenRef.current.clear();
    setSeen([]);
    phaseRef.current = "playing";
    setOrder(nextOrder);
    setSlots(emptySlots());
    setSelected(null);
    setSecondsLeft(DURATION);
    setHover(null);
    setGhost(null);
    setVerdict(null);
    setStrike(IDLE_STRIKE);
    setDust([]);
    setPath(null);
    setLastElapsed(null);
    setLesson(null);
    setHints(POWERS.map(() => false));
    setPhase("playing");
    unlockAudio();
  }

  const tray = order.filter((id) => !slots.includes(id));
  const urgent = phase === "playing" && secondsLeft <= 10;
  const judged = phase === "fallen" || phase === "standing" || (phase === "striking" && strike.impacted);
  const breaking =
    verdict === true && strike.impacted && (strike.progress >= WIN_BREAK || phase === "fallen");
  const zooming = verdict === true && (phase === "striking" || phase === "fallen");
  const camera = zooming ? cameraMove(strike.progress) : { zoom: 1, lift: 0 };
  const shake = strike.trauma * strike.trauma;
  const now = strike.trauma > 0.02 ? performance.now() : 0;

  const orbitEnd = verdict ? ORBIT_S / CLIP : ORBIT_S / 6.4;
  const impactAt = verdict ? WIN_IMPACT : 5.5 / 6.4;
  const stone = path ? stoneAt(strike.progress, path, orbitEnd, impactAt) : null;
  const stoneX = stone?.x ?? 0;
  const stoneY = stone?.y ?? 0;
  const stoneScale = !strike.impacted ? 0.9 + 0.25 * clamp01(strike.progress / impactAt) : verdict ? 1.35 : 1;
  const stoneOpacity =
    phase === "striking" || (verdict === true && phase === "fallen")
      ? strike.progress > 0.001
        ? verdict || !strike.impacted
          ? 1
          : 1 - clamp01((strike.progress - impactAt) / 0.2)
        : 0
      : 0;
  const readingVerse = VERSE_34;
  const readingCite = "Daniel 2:34";

  return (
    <main className="min-h-screen bg-bg text-fg">
      {phase === "intro" ? (
        <IntroScreen onDone={() => setPhase("title")} />
      ) : phase === "help" ? (
        <HelpScreen onBack={() => setPhase("title")} />
      ) : phase === "title" ? (
        <TitleScreen
          best={best}
          onBegin={startRound}
          mode={mode}
          onMode={setMode}
          onHelp={() => setPhase("help")}
          onLarger={() => changeText(1)}
          onSmaller={() => changeText(-1)}
          canLarger={textScale < TEXT_STEPS[TEXT_STEPS.length - 1] - 0.01}
          canSmaller={textScale > TEXT_STEPS[0] + 0.01}
        />
      ) : phase === "triumph" || (phase === "fallen" && verdict) ? (
        <FallScreen
          playing={phase === "triumph"}
          slots={slots}
          best={best}
          elapsed={lastElapsed}
          mode={mode}
          showResult={phase === "fallen"}
          onEnded={finishStrike}
          onAgain={startRound}
        />
      ) : (
        <div className="play-screen">
          <header className="play-head">
            <div className="min-w-0">
              <p className="font-display text-xs tracking-widest text-gold uppercase">
                {t("Daniel's image")}
              </p>
              <h1 className="truncate font-display text-lg leading-tight md:text-2xl">
                {t("Rise and Fall of an Immense Image")}
              </h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <LanguageButton compact />
              {mode === "practice" ? (
                <div className="flex items-center rounded-full border border-line px-3 py-2 font-display text-gold">
                  {t("Practice")}
                </div>
              ) : (
                <div
                  className={cx(
                    "flex items-center gap-2 rounded-full border px-3 py-2",
                    urgent ? "border-ember text-ember" : "border-line text-gold",
                  )}
                  aria-live="off"
                >
                  <Timer className="size-4" aria-hidden="true" />
                  <span className="font-display text-lg tabular-nums">{formatClock(secondsLeft)}</span>
                </div>
              )}
              {phase === "playing" && mode !== "practice" ? (
                <button type="button" className="action rounded-card bg-gold px-3 py-2 font-display text-sm tracking-wide text-bg" data-testid="cut" onClick={beginStrike} disabled={lesson != null}>
                  {t("Cut the stone")}
                </button>
              ) : null}
              {mode === "practice" && phase === "playing" && isCorrectOrder(slots) && lesson == null ? (
                <button type="button" className="action rounded-card bg-gold px-3 py-2 font-display text-sm tracking-wide text-bg" onClick={() => setPhase("title")}>
                  {t("Back")}
                </button>
              ) : null}
              {phase === "fallen" || phase === "standing" ? (
                <button type="button" className="action rounded-card bg-gold px-3 py-2 font-display text-sm tracking-wide text-bg" data-testid="again" onClick={startRound}>
                  {t("Rise again")}
                </button>
              ) : null}
            </div>
          </header>

          <section className="play-stage" aria-label={t("The immense image")}>
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(ellipse at 50% 40%, color-mix(in srgb, var(--color-gold) 10%, transparent), transparent 62%)",
                }}
                aria-hidden="true"
              />
              <div
                ref={sceneRef}
                className="strike-view"
                style={
                  zooming
                    ? {
                        transform: `translateY(${camera.lift}px) scale(${camera.zoom})`,
                        transformOrigin: path ? `${path.toX}px ${path.toY}px` : "50% 82%",
                      }
                    : undefined
                }
              >
              <div className="play-fit">
              <div className="statue-pad">
              <div
                className={cx("statue-frame", breaking && "is-breaking")}
                style={
                  !breaking && shake > 0.001
                    ? {
                        transform: `translate(${Math.sin(now * 0.05) * 12 * shake}px, ${Math.cos(now * 0.07) * 8 * shake}px) rotate(${Math.sin(now * 0.04) * 1.2 * shake}deg)`,
                      }
                    : undefined
                }
              >
                {PARTS.map((part, index) => {
                  const id = slots[index];
                  const truth = POWERS[index]!;
                  const correct = id === truth.id;
                  const isFeet = index === PARTS.length - 1;
                  const hit = isFeet
                    ? { top: 0.8, height: 0.24, left: -0.18, width: 1.36 }
                    : { top: part.top, height: part.height, left: 0, width: 1 };
                  const metalTop = ((part.top - hit.top) / hit.height) * 100;
                  const metalHeight = (part.height / hit.height) * 100;
                  const metalLeft = ((-hit.left) / hit.width) * 100;
                  const metalWidth = (1 / hit.width) * 100;
                  return (
                    <button
                      key={part.part}
                      ref={isFeet ? feetRef : undefined}
                      type="button"
                      data-slot={index}
                      data-testid={`slot-${index}`}
                      className={cx(
                        "statue-hit",
                        isFeet && "is-feet",
                        hover === index && "is-hover",
                        id != null && "is-set",
                        hints[index] && id == null && "is-hint",
                        selected != null && selected === id && "is-hover",
                        judged && correct && "is-right",
                        judged && id != null && !correct && "is-wrong",
                      )}
                      style={{
                        top: `${hit.top * 100}%`,
                        height: `${hit.height * 100}%`,
                        left: `${hit.left * 100}%`,
                        width: `${hit.width * 100}%`,
                        ["--i" as string]: index,
                        ["--tilt" as string]: index % 2 === 0 ? "-6deg" : "7deg",
                      }}
                      onPointerDown={(event) => {
                        if (id) startDrag(event, id);
                      }}
                      onPointerUp={(event) => {
                        if (dragRef.current || pauseRef.current) return;
                        if (phaseRef.current !== "playing") return;
                        const choice = selectedRef.current;
                        if (!choice) return;
                        const chip = document.querySelector(`[data-testid="chip-${choice}"]`);
                        const from =
                          chip instanceof HTMLElement
                            ? {
                                x: chip.getBoundingClientRect().left + chip.getBoundingClientRect().width / 2,
                                y: chip.getBoundingClientRect().top + chip.getBoundingClientRect().height / 2,
                              }
                            : { x: event.clientX, y: event.clientY };
                        place(choice, index, from);
                        setSelected(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        if (phaseRef.current !== "playing" || pauseRef.current) return;
                        const choice = selectedRef.current;
                        if (choice) {
                          place(choice, index);
                          setSelected(null);
                          return;
                        }
                        if (id) setSelected(id);
                      }}
                    >
                      <span
                        className={cx("statue-metal", id ? metalClass(id) : "metal-stone")}
                        style={{
                          top: `${metalTop}%`,
                          height: `${metalHeight}%`,
                          left: `${metalLeft}%`,
                          width: `${metalWidth}%`,
                          ["--mask-h" as string]: `${100 / part.height}%`,
                          ["--mask-y" as string]: `${(part.top / (1 - part.height)) * 100}%`,
                        }}
                      />
                      <span className="statue-tag" style={isFeet ? { top: `${metalTop + metalHeight / 2}%`, right: `calc(${((1 - hit.left) / hit.width) * 100}% + 0.45rem)` } : undefined}>
                        {t(part.part)}
                      </span>
                      {hints[index] && id == null ? <span className="statue-hint">{t(truth.name)}</span> : null}
                    </button>
                  );
                })}
                {PARTS.map((part, index) => {
                  const truth = POWERS[index]!;
                  const filled = slots[index] === truth.id && seen.includes(truth.id) && phase === "playing" && lesson == null;
                  if (!filled) return null;
                  const isFeet = index === PARTS.length - 1;
                  const hit = isFeet
                    ? { top: 0.8, height: 0.24, left: -0.18, width: 1.36 }
                    : { top: part.top, height: part.height, left: 0, width: 1 };
                  return (
                    <button
                      key={`replay-${part.part}`}
                      type="button"
                      className="part-replay"
                      style={{
                        top: `${hit.top * 100}%`,
                        left: `${(hit.left + hit.width) * 100}%`,
                      }}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => {
                        pauseRef.current = true;
                        setLesson(truth.id);
                      }}
                    >
                      {t("Replay")}
                    </button>
                  );
                })}
                {glow ? <span className="finger-glow" style={{ left: glow.x, top: glow.y }} /> : null}
                {phase === "playing" && mode !== "practice" && best != null ? (
                  <>
                    <div
                      className={cx("pace-mark", DURATION - secondsLeft > best && "is-late")}
                      style={{ top: `${Math.min(98, ((DURATION - secondsLeft) / DURATION) * 100)}%` }}
                    />
                    <div
                      className="best-mark"
                      style={{ top: `${Math.min(96, Math.max(3, (best / DURATION) * 100))}%` }}
                    >
                      <span>
                        {t("Best")} {formatElapsed(best)}
                      </span>
                    </div>
                  </>
                ) : null}
              </div>
              </div>
              </div>

              {phase === "striking" || phase === "fallen" ? (
                <div
                  className="stone"
                  style={{
                    left: stoneX,
                    top: stoneY,
                    opacity: stoneOpacity,
                    zIndex: stone?.behind ? 4 : 30,
                    transform: `translate(-50%, -50%) scale(${stoneScale})`,
                  }}
                  aria-hidden="true"
                />
              ) : null}

              {dust.map((speck) => (
                <span
                  key={speck.id}
                  className="dust"
                  style={{
                    left: path?.toX ?? 0,
                    top: path?.toY ?? 0,
                    ["--dx" as string]: speck.dx,
                    ["--dy" as string]: speck.dy,
                    ["--delay" as string]: speck.delay,
                  }}
                  aria-hidden="true"
                />
              ))}

              <div className="ground" aria-hidden="true" />
              </div>

              {phase === "reading" ? (
                <figure className="verse-card" data-testid="verse">
                  <blockquote>
                    <p>{t(readingVerse)}</p>
                  </blockquote>
                  <figcaption>{t(readingCite)}</figcaption>
                </figure>
              ) : null}

              {phase === "playing" ? (
              <div className="power-overlay" data-tray>
                <ul className="grid grid-cols-1 gap-2">
                  {tray.map((id) => {
                    const power = powerById(id);
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          data-testid={`chip-${id}`}
                          className={cx("name-token", selected === id && "is-selected", phase !== "playing" && "is-dim")}
                          aria-pressed={selected === id}
                          draggable={false}
                          onPointerDown={(event) => startDrag(event, id)}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            if (phaseRef.current !== "playing" || pauseRef.current) return;
                            setSelected((current) => (current === id ? null : id));
                          }}
                        >
                          {t(chipLabel(power.id, mode))}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {mode === "practice" && isCorrectOrder(slots) ? (
                  <p className="power-hint">{t("Every part is true.")}</p>
                ) : tray.length === 0 && phase === "playing" ? (
                  <p className="power-hint">{t("Every part is filled. Cut the stone, or drag a name back here.")}</p>
                ) : null}
              </div>
              ) : null}

              {phase === "playing" && lesson ? (
                <NationLesson
                  id={lesson}
                  onClose={() => {
                    pauseRef.current = false;
                    setLesson(null);
                  }}
                />
              ) : null}

              {phase === "fallen" || phase === "standing" ? (
                <div className="play-result">
                  <Result slots={slots} best={best} elapsed={lastElapsed} won={verdict === true} mode={mode} />
                </div>
              ) : null}
            </section>
        </div>
      )}

      {ghost ? (
        <div className="name-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          {t(chipLabel(ghost.id, mode))}
        </div>
      ) : null}
      {flight ? (
        <div
          key={flight.key}
          className={cx("name-ghost", "is-flying", flightLive && "is-landed")}
          style={{ left: flightLive ? flight.toX : flight.x, top: flightLive ? flight.toY : flight.y }}
          aria-hidden="true"
        >
          {t(chipLabel(flight.id, mode))}
        </div>
      ) : null}
    </main>
  );
}

function FallScreen({
  playing,
  slots,
  best,
  elapsed,
  mode,
  showResult,
  onEnded,
  onAgain,
}: {
  playing: boolean;
  slots: readonly (PowerId | null)[];
  best: number | null;
  elapsed: number | null;
  mode: MarchMode;
  showResult: boolean;
  onEnded: () => void;
  onAgain: () => void;
}) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const ended = useRef(false);
  const finish = () => {
    if (ended.current) return;
    ended.current = true;
    onEnded();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playing) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "true");
    const start = () => {
      const pending = video.play();
      if (pending) pending.catch(() => {});
    };
    if (video.readyState >= 2) start();
    else video.addEventListener("loadeddata", start, { once: true });
    return () => video.removeEventListener("loadeddata", start);
  }, [playing]);

  return (
    <div className="intro-screen">
      <video
        ref={videoRef}
        className="intro-video"
        src={`${import.meta.env.BASE_URL}immense-strike.mp4`}
        poster={`${import.meta.env.BASE_URL}immense-strike.jpg`}
        width={448}
        height={672}
        autoPlay={playing}
        muted
        playsInline
        preload="auto"
        controls={false}
        onEnded={finish}
        onError={finish}
      />
      {showResult ? (
        <div className="fall-result">
          <Result slots={slots} best={best} elapsed={elapsed} won mode={mode} />
          <button type="button" className="action mt-3 w-full rounded-card bg-gold px-4 py-2 font-display text-sm tracking-wide text-bg" data-testid="again" onClick={onAgain}>
            {t("Rise again")}
          </button>
        </div>
      ) : (
        <button type="button" className="intro-skip" onClick={finish}>
          {t("Skip")}
        </button>
      )}
    </div>
  );
}

function IntroScreen({ onDone }: { onDone: () => void }) {
  const t = useT();
  const done = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "true");
    const start = () => {
      const pending = video.play();
      if (pending) pending.catch(() => {});
    };
    if (video.readyState >= 2) start();
    else video.addEventListener("loadeddata", start, { once: true });
    return () => video.removeEventListener("loadeddata", start);
  }, []);

  return (
    <div className="intro-screen">
      <video
        ref={videoRef}
        className="intro-video"
        src={`${import.meta.env.BASE_URL}immense-intro.mp4`}
        poster={`${import.meta.env.BASE_URL}immense-intro.jpg`}
        width={448}
        height={672}
        autoPlay
        muted
        playsInline
        preload="auto"
        controls={false}
        onEnded={finish}
        onError={finish}
      />
      <button type="button" className="intro-skip" onClick={finish}>
        Skip
      </button>
    </div>
  );
}

const LANGUAGES = [
  ["en", "English"],
  ["es", "Español"],
  ["pt", "Português"],
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["it", "Italiano"],
  ["ru", "Русский"],
  ["zh-CN", "中文"],
  ["ja", "日本語"],
  ["ko", "한국어"],
  ["ar", "العربية"],
  ["hi", "हिन्दी"],
  ["tl", "Filipino"],
  ["sw", "Kiswahili"],
] as const;

function LanguageButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const setLang = useSetLang();
  const t = useT();

  return (
    <div className="language-control">
      <button
        type="button"
        className={cx(
          "action rounded-card border border-line bg-surface font-display tracking-wide text-gold",
          compact ? "px-2 py-1 text-xs" : "px-5 py-3 text-lg",
        )}
        aria-expanded={open}
        aria-controls="language-menu"
        onClick={() => setOpen((value) => !value)}
      >
        {t("Language")}
      </button>
      {open ? (
        <div id="language-menu" className={cx("language-menu", compact && "is-end")} role="menu">
          {LANGUAGES.map(([code, label]) => (
            <button
              key={code}
              type="button"
              role="menuitem"
              className="language-option"
              onClick={() => {
                setLang(code);
                setOpen(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function HelpScreen({ onBack }: { onBack: () => void }) {
  const t = useT();
  return (
    <div className="help-screen">
      <button type="button" className="help-back" onClick={onBack}>
        {t("Back")}
      </button>
      <h1 className="mt-8 font-display text-4xl text-gold sm:text-5xl">{t("Help")}</h1>
      <div className="mt-8">
        <LanguageButton />
      </div>
      <p className="help-note">{t("A language change sends the app’s labels to Google Translate.")}</p>
      <SourceLine label="All copyright acknowledged" />
    </div>
  );
}

function TitleScreen({
  best,
  onBegin,
  onHelp,
  onLarger,
  onSmaller,
  canLarger,
  canSmaller,
  mode,
  onMode,
}: {
  best: number | null;
  onBegin: () => void;
  onHelp: () => void;
  onLarger: () => void;
  onSmaller: () => void;
  canLarger: boolean;
  canSmaller: boolean;
  mode: MarchMode;
  onMode: (mode: MarchMode) => void;
}) {
  const t = useT();
  return (
    <div className="title-screen">
      <div className="text-tools">
        <button type="button" className="text-tool" onClick={onLarger} disabled={!canLarger} aria-label="Larger text">
          +A
        </button>
        <button type="button" className="text-tool" onClick={onSmaller} disabled={!canSmaller} aria-label="Smaller text">
          -A
        </button>
        <button type="button" className="help-link" onClick={onHelp}>
          {t("info/language")}
        </button>
      </div>
      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)_9rem] items-center gap-4 px-4 py-6 sm:grid-cols-[minmax(0,1fr)_15rem] md:px-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
      <div className="max-w-xl">
        <p className="font-display text-sm tracking-widest text-gold uppercase">{t("Five kingdoms")}</p>
        <h1 className="mt-3 font-display text-4xl leading-tight text-balance sm:text-5xl lg:text-6xl">
          {t("Rise and Fall of an Immense Image")}
        </h1>
        <div className="mode-row mt-5" role="group" aria-label="March">
          <button
            type="button"
            className={cx("mode-choice", mode === "kingdoms" && "is-on")}
            aria-pressed={mode === "kingdoms"}
            onClick={() => onMode("kingdoms")}
          >
            {t("Kingdoms")}
          </button>
          <button
            type="button"
            className={cx("mode-choice", mode === "metals" && "is-on")}
            aria-pressed={mode === "metals"}
            onClick={() => onMode("metals")}
          >
            {t("Metals")}
          </button>
          <button
            type="button"
            className={cx("mode-choice", mode === "practice" && "is-on")}
            aria-pressed={mode === "practice"}
            onClick={() => onMode("practice")}
          >
            {t("Practice")}
          </button>
        </div>
        <p className="mt-2 max-w-lg text-base text-muted">
          {mode === "practice"
            ? t("No timer. A wrong part shows the right name. Try that part again.")
            : mode === "metals"
              ? t("Match gold, silver, copper, iron, and iron and clay.")
              : t("Match the five kingdoms, head to feet.")}
        </p>
        <button
          type="button"
          className="action mt-6 rounded-card bg-gold px-8 py-4 font-display text-2xl tracking-wide text-bg"
          data-testid="begin"
          onClick={onBegin}
        >
          {t("Start")}
        </button>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-fg sm:text-xl">
          {mode === "practice"
            ? t("Drag each name onto the image. There is no timer and the image does not fall.")
            : t("Drag each name onto the image. When the timer ends, if the order is correct, see Daniel 2:34, 45 in action.")}
        </p>
        <p className="mt-4 text-base text-muted">
          {best == null ? t("No fall recorded yet.") : `${t("Best fall")} ${formatElapsed(best)}`}
        </p>
      </div>
      <button
        type="button"
        className="title-plate w-full rounded-card border border-line bg-surface px-2 pt-3 pb-2 text-left sm:px-3 sm:pt-4 sm:pb-3"
        onClick={onBegin}
        aria-label="Start"
      >
        <img
          src={`${import.meta.env.BASE_URL}immense-title.gif`}
          width={360}
          height={540}
          alt=""
          className="title-statue mx-auto block h-auto w-full object-contain object-top"
          decoding="async"
          fetchPriority="high"
        />
        <span className="mt-3 hidden text-center font-display text-xs tracking-widest text-gold uppercase sm:block">
          {t("Gold, silver, copper, iron and clay")}
        </span>
      </button>
      </div>
    </div>
  );
}

const IMAGE_SOURCE = "https://www.jw.org/en/library/bible/nwt/appendix-b/daniel-2-image/";

const MARCH_DATES = [
  ["607 B.C.E.", "Start of Babylon as the world power (Nebuchadnezzar destroys Jerusalem)."],
  ["539 B.C.E. (and 537 B.C.E.)", "Medo-Persia conquers Babylon; Cyrus decrees the return of the Jews to Jerusalem."],
  ["331 B.C.E.", "Greece becomes the world power (Alexander the Great conquers Persia)."],
  ["63 B.C.E. / 30 B.C.E. (and 70 C.E.)", "Rome begins ruling over Israel / emerges as dominant power; later destroys Jerusalem."],
  ["1914–1918 C.E.", "Anglo-American World Power comes into being during World War I."],
] as const;

function SourceLine({ label }: { label: string }) {
  const t = useT();
  return (
    <p className="source-line">
      {t(label)}
      <a href={IMAGE_SOURCE} target="_blank" rel="noreferrer">
        {IMAGE_SOURCE}
      </a>
    </p>
  );
}
function Result({
  slots,
  best,
  elapsed,
  won,
  mode,
}: {
  slots: readonly (PowerId | null)[];
  best: number | null;
  elapsed: number | null;
  won: boolean;
  mode: MarchMode;
}) {
  const t = useT();
  return (
    <div className="rounded-card border border-line bg-bg p-4" data-testid="verdict">
      <h2 className="font-display text-2xl text-gold">{won ? t("Correct") : t("Out of order")}</h2>
      {won ? (
        <>
          <p className="mt-2 font-display text-xl text-fg">{t("I completed it")}</p>
          {elapsed != null ? (
            <p className="mt-1 text-base text-fg">
              {t("Fall recorded")} {formatElapsed(elapsed)}
              {best != null ? ` · ${t("Best")} ${formatElapsed(best)}` : ""}
            </p>
          ) : (
            <p className="mt-1 text-base text-fg">{t("Fall recorded")}</p>
          )}
          <button type="button" className="action share-record mt-3" onClick={() => void shareCompletion(elapsed, best)}>
            {t("Share")}
          </button>
          <ol className="march-dates">
            {MARCH_DATES.map(([when, text]) => (
              <li key={when}>
                <strong>{t(when)}</strong>
                <span> — {t(text)}</span>
              </li>
            ))}
          </ol>
          <SourceLine label="All copyright" />
        </>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t("The image did not break. Head to feet was not the true march.")}
        </p>
      )}
      <ol className="mt-3 flex flex-col gap-1 text-sm">
        {PARTS.map((part, index) => {
          const yours = slots[index];
          const truth = POWERS[index]!;
          const correct = yours === truth.id;
          const yoursLabel = yours ? t(chipLabel(yours, mode)) : t("Empty");
          const truthLabel = t(chipLabel(truth.id, mode));
          return (
            <li key={part.part} className={correct ? "text-gold" : "text-ember"}>
              {t(part.part)}: {yoursLabel}
              {correct ? "" : ` · ${t("true")} ${truthLabel}`}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

async function shareCompletion(elapsed: number | null, best: number | null) {
  const blob = await completionCard(elapsed, best);
  const file = new File([blob], "i-completed-it.png", { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "I completed it", text: "I completed it" });
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "i-completed-it.png";
  link.click();
  URL.revokeObjectURL(url);
}

function completionCard(elapsed: number | null, best: number | null): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("No canvas"));
  ctx.fillStyle = "#100e0c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#d4a45a";
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);
  ctx.fillStyle = "#d4a45a";
  ctx.font = "600 72px Cinzel, Palatino, serif";
  ctx.fillText(lookup("I completed it"), 96, 220);
  ctx.fillStyle = "#f3ead7";
  ctx.font = "600 40px Source Sans 3, sans-serif";
  ctx.fillText(lookup("Rise and Fall of an Immense Image"), 96, 300);
  ctx.font = "600 36px Source Sans 3, sans-serif";
  const recorded =
    elapsed == null ? lookup("Fall recorded") : `${lookup("Fall recorded")} ${formatElapsed(elapsed)}`;
  const bestLine = best == null ? "" : `${lookup("Best")} ${formatElapsed(best)}`;
  ctx.fillText(recorded, 96, 390);
  if (bestLine) ctx.fillText(bestLine, 96, 446);
  POWERS.forEach((power, index) => {
    const y = 560 + index * 110;
    ctx.fillStyle = "#d4a45a";
    ctx.font = "700 34px Source Sans 3, sans-serif";
    ctx.fillText(lookup(PARTS[index]!.part), 96, y);
    ctx.fillStyle = "#f3ead7";
    ctx.font = "600 32px Source Sans 3, sans-serif";
    ctx.fillText(`${lookup(power.name)} · ${lookup(power.metal)}`, 96, y + 46);
  });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No image"))), "image/png");
  });
}
