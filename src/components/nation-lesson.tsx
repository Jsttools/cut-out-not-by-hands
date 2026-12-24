import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useT } from "@/game/i18n";
import type { PowerId } from "@/game/powers";

export const LEARN_URL = "https://www.jw.org/en/library/bible/nwt/appendix-b/daniel-2-image/";

const BABYLON_STEPS = ["Jerusalem destroyed", "People taken to Babylon", "Land left desolate"] as const;

function shuffle(items: readonly string[]): string[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = next[i]!;
    next[i] = next[j]!;
    next[j] = swap;
  }
  return next;
}

function LessonFrame({
  id,
  ready,
  shake,
  onClose,
  children,
}: {
  id: PowerId;
  ready: boolean;
  shake?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <div className="lesson-layer" role="dialog" aria-modal="true" data-testid="lesson" data-lesson={id}>
      <div className={shake ? "lesson-card is-shake" : "lesson-card"}>
        {children}
        <div className="lesson-actions">
          <a className="lesson-link" href={LEARN_URL} target="_blank" rel="noreferrer">
            {t("Learn more")}
          </a>
          {ready ? (
            <button type="button" className="action lesson-go" data-testid="lesson-continue" onClick={onClose}>
              {t("Continue")}
            </button>
          ) : null}
          <button type="button" className="lesson-skip" data-testid="lesson-skip" onClick={onClose}>
            {t("Skip")}
          </button>
        </div>
      </div>
    </div>
  );
}

function BabylonLesson({ onClose }: { onClose: () => void }) {
  const t = useT();
  const steps = BABYLON_STEPS;
  const [pool, setPool] = useState<string[]>(() => shuffle(steps));
  const [placed, setPlaced] = useState<(string | null)[]>([null, null, null]);
  const [ready, setReady] = useState(false);
  const [shake, setShake] = useState(false);
  const tries = useRef(0);
  const origin = useRef({ x: 0, y: 0, label: "" });

  function finish(next: (string | null)[]) {
    if (next.some((item) => item == null)) return;
    const ok = next.every((item, index) => item === steps[index]);
    if (ok) {
      setReady(true);
      return;
    }
    tries.current += 1;
    setShake(true);
    window.setTimeout(() => {
      setShake(false);
      if (tries.current >= 2) {
        setPlaced([...steps]);
        setPool([]);
        setReady(true);
        return;
      }
      setPlaced([null, null, null]);
      setPool(shuffle(steps));
    }, 420);
  }

  function move(label: string, index: number) {
    if (ready) return;
    const next = placed.slice();
    const from = next.indexOf(label);
    const occupant = next[index] ?? null;
    if (from >= 0) next[from] = occupant;
    next[index] = label;
    setPlaced(next);
    setPool((chips) => {
      const without = chips.filter((chip) => chip !== label);
      if (from < 0 && occupant) without.push(occupant);
      if (from >= 0 && occupant) return without.filter((chip) => chip !== occupant);
      return without;
    });
    finish(next);
  }

  function onChipDown(event: ReactPointerEvent<HTMLButtonElement>, label: string) {
    event.currentTarget.setPointerCapture(event.pointerId);
    origin.current = { x: event.clientX, y: event.clientY, label };
  }

  function onChipUp(event: ReactPointerEvent<HTMLButtonElement>, label: string) {
    if (ready) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const slot = target?.closest("[data-step]");
    if (slot instanceof HTMLElement && slot.dataset.step != null) {
      move(label, Number(slot.dataset.step));
      return;
    }
    const moved = Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 8;
    if (!moved) {
      const empty = placed.findIndex((item) => item == null);
      if (empty >= 0) move(label, empty);
    }
  }

  return (
    <LessonFrame id="babylon" ready={ready} shake={shake} onClose={onClose}>
      <p>{t("In 607 B.C.E. Nebuchadnezzar destroys Jerusalem and takes the people into exile.")}</p>
      <p className="lesson-ask">{t("Put these in the order they happened.")}</p>
      <ol className="lesson-slots">
        {placed.map((item, index) => (
          <li key={index}>
            <button
              type="button"
              data-step={index}
              className="lesson-slot"
              onClick={() => {
                if (!item || ready) return;
                setPlaced((current) => {
                  const next = current.slice();
                  next[index] = null;
                  return next;
                });
                setPool((chips) => (chips.includes(item) ? chips : [...chips, item]));
              }}
            >
              <span>{index + 1}</span>
              {item ? t(item) : t("Empty")}
            </button>
          </li>
        ))}
      </ol>
      <div className="lesson-pool">
        {pool.map((item) => (
          <button
            key={item}
            type="button"
            className="lesson-chip"
            onPointerDown={(event) => onChipDown(event, item)}
            onPointerUp={(event) => onChipUp(event, item)}
          >
            {t(item)}
          </button>
        ))}
      </div>
      {ready ? <p className="lesson-result">{t("The land lay desolate until the 70 years ended.")}</p> : null}
    </LessonFrame>
  );
}

function MedoLesson({ onClose }: { onClose: () => void }) {
  const t = useT();
  const steps = ["Medo-Persia conquers Babylon", "Cyrus' decree"] as const;
  const [pool, setPool] = useState<string[]>(() => shuffle(steps));
  const [placed, setPlaced] = useState<(string | null)[]>([null, null]);
  const [ready, setReady] = useState(false);
  const [shake, setShake] = useState(false);
  const tries = useRef(0);
  const origin = useRef({ x: 0, y: 0, label: "" });

  function finish(next: (string | null)[]) {
    if (next.some((item) => item == null)) return;
    const ok = next.every((item, index) => item === steps[index]);
    if (ok) {
      setReady(true);
      return;
    }
    tries.current += 1;
    setShake(true);
    window.setTimeout(() => {
      setShake(false);
      if (tries.current >= 2) {
        setPlaced([...steps]);
        setPool([]);
        setReady(true);
        return;
      }
      setPlaced([null, null]);
      setPool(shuffle(steps));
    }, 420);
  }

  function move(label: string, index: number) {
    if (ready) return;
    const next = placed.slice();
    const from = next.indexOf(label);
    const occupant = next[index] ?? null;
    if (from >= 0) next[from] = occupant;
    next[index] = label;
    setPlaced(next);
    setPool((chips) => {
      const without = chips.filter((chip) => chip !== label);
      if (from < 0 && occupant) without.push(occupant);
      if (from >= 0 && occupant) return without.filter((chip) => chip !== occupant);
      return without;
    });
    finish(next);
  }

  function onChipDown(event: ReactPointerEvent<HTMLButtonElement>, label: string) {
    event.currentTarget.setPointerCapture(event.pointerId);
    origin.current = { x: event.clientX, y: event.clientY, label };
  }

  function onChipUp(event: ReactPointerEvent<HTMLButtonElement>, label: string) {
    if (ready) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const slot = target?.closest("[data-step]");
    if (slot instanceof HTMLElement && slot.dataset.step != null) {
      move(label, Number(slot.dataset.step));
      return;
    }
    const moved = Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 8;
    if (!moved) {
      const empty = placed.findIndex((item) => item == null);
      if (empty >= 0) move(label, empty);
    }
  }

  return (
    <LessonFrame id="medo" ready={ready} shake={shake} onClose={onClose}>
      <p>
        {t(
          "In 539 B.C.E. Medo-Persia conquers Babylon. In 537 B.C.E. Cyrus' decree lets the Jews return to Jerusalem.",
        )}
      </p>
      <p className="lesson-ask">{t("Put these two in the order they happened.")}</p>
      <ol className="lesson-slots">
        {placed.map((item, index) => (
          <li key={index}>
            <button
              type="button"
              data-step={index}
              className="lesson-slot"
              onClick={() => {
                if (!item || ready) return;
                setPlaced((current) => {
                  const next = current.slice();
                  next[index] = null;
                  return next;
                });
                setPool((chips) => (chips.includes(item) ? chips : [...chips, item]));
              }}
            >
              <span>{index + 1}</span>
              {item ? t(item) : t("Empty")}
            </button>
          </li>
        ))}
      </ol>
      <div className={ready ? "lesson-gate is-open" : "lesson-gate"}>
        <span className={ready ? "lesson-people is-walking" : "lesson-people"} aria-hidden="true" />
      </div>
      <div className="lesson-pool">
        {pool.map((item) => (
          <button
            key={item}
            type="button"
            className="lesson-chip"
            onPointerDown={(event) => onChipDown(event, item)}
            onPointerUp={(event) => onChipUp(event, item)}
          >
            {t(item)}
          </button>
        ))}
      </div>
      {ready ? (
        <p className="lesson-result">{t("About 42,360 returned, and the house of Jehovah was to be rebuilt.")}</p>
      ) : null}
    </LessonFrame>
  );
}

function GreeceLesson({ onClose }: { onClose: () => void }) {
  const t = useT();
  const steps = ["Alexander conquers Persia", "He spares Jerusalem"] as const;
  const answers = [
    "After he died the kingdom was split into four parts",
    "Common Greek became the language of the Christian Greek Scriptures",
  ] as const;
  const [pool, setPool] = useState<string[]>(() => shuffle(steps));
  const [placed, setPlaced] = useState<(string | null)[]>([null, null]);
  const [ordered, setOrdered] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [done, setDone] = useState(false);
  const [shake, setShake] = useState(false);
  const tries = useRef(0);
  const origin = useRef({ x: 0, y: 0, label: "" });

  function finish(next: (string | null)[]) {
    if (next.some((item) => item == null)) return;
    const ok = next.every((item, index) => item === steps[index]);
    if (ok) {
      setOrdered(true);
      return;
    }
    tries.current += 1;
    setShake(true);
    window.setTimeout(() => {
      setShake(false);
      if (tries.current >= 2) {
        setPlaced([...steps]);
        setPool([]);
        setOrdered(true);
        return;
      }
      setPlaced([null, null]);
      setPool(shuffle(steps));
    }, 420);
  }

  function move(label: string, index: number) {
    if (ordered) return;
    const next = placed.slice();
    const from = next.indexOf(label);
    const occupant = next[index] ?? null;
    if (from >= 0) next[from] = occupant;
    next[index] = label;
    setPlaced(next);
    setPool((chips) => {
      const without = chips.filter((chip) => chip !== label);
      if (from < 0 && occupant) without.push(occupant);
      if (from >= 0 && occupant) return without.filter((chip) => chip !== occupant);
      return without;
    });
    finish(next);
  }

  function onChipDown(event: ReactPointerEvent<HTMLButtonElement>, label: string) {
    event.currentTarget.setPointerCapture(event.pointerId);
    origin.current = { x: event.clientX, y: event.clientY, label };
  }

  function onChipUp(event: ReactPointerEvent<HTMLButtonElement>, label: string) {
    if (ordered) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const slot = target?.closest("[data-step]");
    if (slot instanceof HTMLElement && slot.dataset.step != null) {
      move(label, Number(slot.dataset.step));
      return;
    }
    const moved = Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 8;
    if (!moved) {
      const empty = placed.findIndex((item) => item == null);
      if (empty >= 0) move(label, empty);
    }
  }

  function pick(label: string, correct: boolean) {
    if (done) return;
    if (correct) {
      const next = chosen.includes(label) ? chosen : [...chosen, label];
      setChosen(next);
      if (next.length >= answers.length) setDone(true);
      return;
    }
    const next = misses + 1;
    setMisses(next);
    setShake(true);
    window.setTimeout(() => setShake(false), 420);
    if (next >= 2) {
      setChosen([...answers]);
      setDone(true);
    }
  }

  return (
    <LessonFrame id="greece" ready={done} shake={shake} onClose={onClose}>
      <p>{t("In 331 B.C.E. Alexander conquers Persia and spares Jerusalem.")}</p>
      <p className="lesson-ask">
        {ordered ? t("What came from Alexander's conquest?") : t("Put these two in the order they happened.")}
      </p>
      {ordered ? null : (
        <ol className="lesson-slots">
          {placed.map((item, index) => (
            <li key={index}>
              <button
                type="button"
                data-step={index}
                className="lesson-slot"
                onClick={() => {
                  if (!item || ordered) return;
                  setPlaced((current) => {
                    const next = current.slice();
                    next[index] = null;
                    return next;
                  });
                  setPool((chips) => (chips.includes(item) ? chips : [...chips, item]));
                }}
              >
                <span>{index + 1}</span>
                {item ? t(item) : t("Empty")}
              </button>
            </li>
          ))}
        </ol>
      )}
      {ordered ? (
        <div className="lesson-horns" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : null}
      <div className="lesson-pool">
        {ordered
          ? [...answers, "Jerusalem was destroyed"].map((item) => (
              <button
                key={item}
                type="button"
                className={chosen.includes(item) ? "lesson-chip is-set" : "lesson-chip"}
                disabled={done}
                onClick={() => pick(item, (answers as readonly string[]).includes(item))}
              >
                {t(item)}
              </button>
            ))
          : pool.map((item) => (
              <button
                key={item}
                type="button"
                className="lesson-chip"
                onPointerDown={(event) => onChipDown(event, item)}
                onPointerUp={(event) => onChipUp(event, item)}
              >
                {t(item)}
              </button>
            ))}
      </div>
      {done ? <p className="lesson-result">{t("First-century Christians used that common Greek.")}</p> : null}
    </LessonFrame>
  );
}

function RomeLesson({ onClose }: { onClose: () => void }) {
  const t = useT();
  const impact = [
    "Destroyed Jerusalem and the temple in 70 C.E.",
    "Persecuted Christians who refused emperor worship",
  ] as const;
  const [fled, setFled] = useState(false);
  const [closed, setClosed] = useState(false);
  const [impactChosen, setImpactChosen] = useState<string[]>([]);
  const [impactMisses, setImpactMisses] = useState(0);
  const [impactDone, setImpactDone] = useState(false);
  const [roads, setRoads] = useState(false);
  const [roadMisses, setRoadMisses] = useState(0);
  const [shake, setShake] = useState(false);
  const ready = fled || closed;

  useEffect(() => {
    const timer = window.setTimeout(() => setClosed(true), 6500);
    return () => window.clearTimeout(timer);
  }, []);

  function shakeOnce() {
    setShake(true);
    window.setTimeout(() => setShake(false), 420);
  }

  function pickImpact(label: string, correct: boolean) {
    if (impactDone) return;
    if (correct) {
      const next = impactChosen.includes(label) ? impactChosen : [...impactChosen, label];
      setImpactChosen(next);
      if (next.length >= impact.length) setImpactDone(true);
      return;
    }
    const next = impactMisses + 1;
    setImpactMisses(next);
    shakeOnce();
    if (next >= 2) {
      setImpactChosen([...impact]);
      setImpactDone(true);
    }
  }

  function pickRoads(correct: boolean) {
    if (roads) return;
    if (correct) {
      setRoads(true);
      return;
    }
    const next = roadMisses + 1;
    setRoadMisses(next);
    shakeOnce();
    if (next >= 2) setRoads(true);
  }

  return (
    <LessonFrame id="rome" ready={roads} shake={shake} onClose={onClose}>
      <p>{t("Rome rules Israel from 63 B.C.E. In 70 C.E. Titus destroys Jerusalem and the temple.")}</p>
      <div className="lesson-city">
        <span className={closed && !fled ? "lesson-ring is-shut" : "lesson-ring"} />
        <span>{t("Jerusalem")}</span>
      </div>
      {ready ? (
        <p className="lesson-ask">
          {impactDone
            ? t("What helped the good news spread under Rome?")
            : t("What did Rome do to God's people?")}
        </p>
      ) : null}
      <div className="lesson-pool">
        {!ready ? (
          <button
            type="button"
            className="lesson-chip"
            onClick={() => {
              if (!closed) setFled(true);
            }}
          >
            {t("Flee to the mountains")}
          </button>
        ) : null}
        {ready && !impactDone
          ? [...impact, "Spared the temple"].map((item) => (
              <button
                key={item}
                type="button"
                className={impactChosen.includes(item) ? "lesson-chip is-set" : "lesson-chip"}
                onClick={() => pickImpact(item, (impact as readonly string[]).includes(item))}
              >
                {t(item)}
              </button>
            ))
          : null}
        {impactDone
          ? ["Roman roads and the peace of the empire", "The temple remaining"].map((item) => (
              <button
                key={item}
                type="button"
                className={roads && item.startsWith("Roman") ? "lesson-chip is-set" : "lesson-chip"}
                disabled={roads}
                onClick={() => pickRoads(item.startsWith("Roman"))}
              >
                {t(item)}
              </button>
            ))
          : null}
      </div>
      {impactDone ? (
        <p className="lesson-result">
          {t("Christians who left were spared. Worship centered on the temple ended.")}
        </p>
      ) : null}
      {roads ? (
        <p className="lesson-result">{t("Those roads helped the good news reach many people.")}</p>
      ) : null}
    </LessonFrame>
  );
}

function AngloLesson({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [tries, setTries] = useState(0);
  const [right, setRight] = useState(false);
  const [told, setTold] = useState(false);
  const [shake, setShake] = useState(false);
  const ready = right || tries >= 2;

  function choose(correct: boolean) {
    if (ready) return;
    if (correct) {
      setRight(true);
      return;
    }
    setShake(true);
    setTries((count) => count + 1);
    window.setTimeout(() => setShake(false), 420);
  }

  return (
    <LessonFrame id="anglo" ready={ready} shake={shake} onClose={onClose}>
      <p>
        {t("During 1914–1918 this world power comes into being. In 1914 God's Kingdom begins to rule.")}
      </p>
      <p className="lesson-ask">{t("What began in 1914?")}</p>
      <div className="lesson-pool">
        <button type="button" className="lesson-chip" onClick={() => choose(false)}>
          {t("Another human empire")}
        </button>
        <button type="button" className="lesson-chip" onClick={() => choose(true)}>
          {t("God's Kingdom begins to rule")}
        </button>
        <button type="button" className="lesson-chip" onClick={() => setTold(true)}>
          {t("What changed in 1914?")}
        </button>
      </div>
      {told ? (
        <p className="lesson-result">{t("The good news of that Kingdom was to be preached.")}</p>
      ) : null}
      {ready ? (
        <p className="lesson-result">
          {t("During the 1914–1918 war this power also opposed that preaching.")}
        </p>
      ) : null}
    </LessonFrame>
  );
}

export function NationLesson({ id, onClose }: { id: PowerId; onClose: () => void }) {
  if (id === "babylon") return <BabylonLesson onClose={onClose} />;
  if (id === "medo") return <MedoLesson onClose={onClose} />;
  if (id === "greece") return <GreeceLesson onClose={onClose} />;
  if (id === "rome") return <RomeLesson onClose={onClose} />;
  return <AngloLesson onClose={onClose} />;
}
