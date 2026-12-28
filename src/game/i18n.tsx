import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PARTS, POWERS } from "@/game/powers";

const KEY = "immense-lang";

export const PHRASES = [
  "Start",
  "Skip",
  "Language",
  "info/language",
  "Help",
  "Back",
  "Kingdoms",
  "Metals",
  "Practice",
  "Five kingdoms",
  "Rise and Fall of an Immense Image",
  "Daniel's image",
  "The immense image",
  "Cut the stone",
  "Rise again",
  "Share",
  "Correct",
  "Out of order",
  "I completed it",
  "Fall recorded",
  "Best",
  "Best fall",
  "No fall recorded yet.",
  "Empty",
  "true",
  "All copyright",
  "All copyright acknowledged",
  "Daniel 2:34",
  "Gold, silver, copper, iron and clay",
  "Match gold, silver, copper, iron, and iron and clay.",
  "Match the five kingdoms, head to feet.",
  "No timer. A wrong part shows the right name. Try that part again.",
  "Drag each name onto the image. There is no timer and the image does not fall.",
  "Every part is true.",
  "Drag each name onto the image. When the timer ends, if the order is correct, see Daniel 2:34, 45 in action.",
  "Every part is filled. Cut the stone, or drag a name back here.",
  "The image did not break. Head to feet was not the true march.",
  "A language change sends the app’s labels to Google Translate.",
  "You looked on until a stone was cut out, not by hands, and it struck the image on its feet of iron and of clay and crushed them.",
  "607 B.C.E.",
  "Start of Babylon as the world power (Nebuchadnezzar destroys Jerusalem).",
  "539 B.C.E. (and 537 B.C.E.)",
  "Medo-Persia conquers Babylon; Cyrus decrees the return of the Jews to Jerusalem.",
  "331 B.C.E.",
  "Greece becomes the world power (Alexander the Great conquers Persia).",
  "63 B.C.E. / 30 B.C.E. (and 70 C.E.)",
  "Rome begins ruling over Israel / emerges as dominant power; later destroys Jerusalem.",
  "1914–1918 C.E.",
  "Anglo-American World Power comes into being during World War I.",
  "Learn more",
  "Continue",
  "Replay",
  "Empty",
  "Jerusalem",
  "One kingdom",
  "In 607 B.C.E. Nebuchadnezzar destroys Jerusalem and takes the people into exile.",
  "Put these in the order they happened.",
  "Jerusalem destroyed",
  "People taken to Babylon",
  "Land left desolate",
  "The land lay desolate until the 70 years ended.",
  "In 539 B.C.E. Medo-Persia conquers Babylon. In 537 B.C.E. Cyrus' decree lets the Jews return to Jerusalem.",
  "Put these two in the order they happened.",
  "Medo-Persia conquers Babylon",
  "Cyrus' decree",
  "About 42,360 returned, and the house of Jehovah was to be rebuilt.",
  "In 331 B.C.E. Alexander conquers Persia and spares Jerusalem.",
  "Alexander conquers Persia",
  "He spares Jerusalem",
  "What came from Alexander's conquest?",
  "After he died the kingdom was split into four parts",
  "Common Greek became the language of the Christian Greek Scriptures",
  "Jerusalem was destroyed",
  "First-century Christians used that common Greek.",
  "Rome rules Israel from 63 B.C.E. In 70 C.E. Titus destroys Jerusalem and the temple.",
  "Flee to the mountains",
  "Flee before the ring closes.",
  "Too late. Jerusalem was shut in.",
  "What did Rome do to God's people?",
  "Destroyed Jerusalem and the temple in 70 C.E.",
  "Persecuted Christians who refused emperor worship",
  "Spared the temple",
  "Christians who left were spared. Worship centered on the temple ended.",
  "Worship centered on the temple ended.",
  "What helped the good news spread under Rome?",
  "Roman roads and the peace of the empire",
  "The temple remaining",
  "Those roads helped the good news reach many people.",
  "During 1914–1918 this world power comes into being. In 1914 God's Kingdom begins to rule.",
  "What began in 1914?",
  "Another human empire",
  "God's Kingdom begins to rule",
  "What changed in 1914?",
  "The good news of that Kingdom was to be preached.",
  "What did this power do to the preaching?",
  "Opposed the preaching",
  "Left the preaching alone",
  "During the 1914–1918 war this power also opposed that preaching.",
  ...POWERS.flatMap((power) => [power.name, power.metal]),
  ...PARTS.map((part) => part.part),
];

type Dict = Record<string, string>;

type I18nValue = {
  lang: string;
  dict: Dict;
  setLang: (code: string) => void;
};

const Ctx = createContext<I18nValue>({
  lang: "en",
  dict: {},
  setLang: () => {},
});

let liveLang = "en";
let liveDict: Dict = {};

export function lookup(text: string): string {
  if (!text || liveLang === "en") return text;
  return liveDict[text] ?? text;
}

async function translateLine(text: string, lang: string): Promise<string> {
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", "en");
  url.searchParams.set("tl", lang);
  url.searchParams.set("dt", "t");
  url.searchParams.set("q", text);
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as [[string][]];
  return data[0].map((part) => part[0]).join("");
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState("en");
  const [dict, setDict] = useState<Dict>({});

  liveLang = lang;
  liveDict = dict;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved && saved !== "en") setLangState(saved);
    } catch {
      /* ignore a blocked store */
    }
  }, []);

  useEffect(() => {
    if (lang === "en") {
      setDict({});
      return;
    }
    let cancel = false;
    const queue = [...new Set(PHRASES)];
    const next: Dict = {};
    const worker = async () => {
      while (queue.length && !cancel) {
        const phrase = queue.shift();
        if (!phrase) return;
        try {
          next[phrase] = await translateLine(phrase, lang);
        } catch {
          next[phrase] = phrase;
        }
        if (!cancel) setDict({ ...next });
      }
    };
    void Promise.all(Array.from({ length: 5 }, () => worker()));
    return () => {
      cancel = true;
    };
  }, [lang]);

  const setLang = (code: string) => {
    try {
      localStorage.setItem(KEY, code);
    } catch {
      /* ignore a blocked store */
    }
    setDict({});
    setLangState(code);
  };

  return <Ctx.Provider value={{ lang, dict, setLang }}>{children}</Ctx.Provider>;
}

export function useT(): (text: string) => string {
  const { lang, dict } = useContext(Ctx);
  return (text: string) => {
    if (!text || lang === "en") return text;
    return dict[text] ?? text;
  };
}

export function useSetLang(): (code: string) => void {
  return useContext(Ctx).setLang;
}
