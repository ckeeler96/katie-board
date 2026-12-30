import { Fragment, useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { toDate } from "./dates";
import { Flyover } from "./Dragons";
import { capture } from "./flags";
import { Mochi } from "./Mochi";
import { still } from "./Rocket";
import { say } from "./toast";

/* Little surprises for someone who loves Chick-fil-A and Milo's sweet tea. All drawn here; nothing is looked up. */

const CHICKEN = /\bchi(ck|c|k)[\s\u2010-\u2014-]*fil+[\s\u2010-\u2014-]*(a|et)\b|\bcfa\b/i;
const TEA = /\bmilo(['’]?s\b(?!\s+kitchen)|\b.*\btea\b)/i; // Milo's Kitchen makes dog treats
export const isChicken = (title: string) => CHICKEN.test(title);
export const isTea = (name: string) => TEA.test(name);

/** Closed on Sundays, wherever it is. A homemade copy of it isn't. */
export const isClosed = (title: string, day: string, out: boolean) =>
  isChicken(title) && !!day && toDate(day).getDay() === 0 && (out || !title.replace(CHICKEN, "").trim());
export const CLOSED = "It's Sunday. They're closed. Mochi is devastated too.";

export const Sandwich = () => (
  <svg className="sandwich" viewBox="0 0 32 26" aria-hidden>
    <path className="bun" d="M3 12C3 5 9 2 16 2s13 3 13 10Z" />
    <path className="seed" d="M10 7l1.5-.8M16 5.2h1.6M21.5 7.6l1.4.8" />
    <path className="pickle" d="M6 12h7v2.5H6ZM18 12h7v2.5h-7Z" />
    <path className="chicken" d="M2 15.5c1-2 3-1.5 5-1.5h18c2 0 4-.5 5 1.5s-1 4-3 3.5-3 .8-5 .6-3-.8-5-.4-4 .6-6 .2-3 .4-5 0-5-1.9-4-3.9Z" />
    <path className="bun" d="M4 20h24c0 3-2 4.5-5 4.5H9c-3 0-5-1.5-5-4.5Z" />
  </svg>
);

/** Shows as soon as she types it, before anything is saved. */
export function ChickenNote({ title, day, out }: { title: string; day: string; out: boolean }) {
  const chicken = isChicken(title);
  const closed = isClosed(title, day, out);
  useEffect(() => { if (chicken) capture(closed ? "sunday" : "sign"); }, [chicken, closed]);
  if (!chicken) return null;
  const lines = closed ? ["CLOZED", "SUNDAY"] : ["EAT MOR", "CHIKIN"];
  return (
    <div className="chicken-note" role="status">
      <Mochi />
      <svg className="cat-sign" viewBox="0 0 150 112" role="img" aria-label={closed ? "Mochi's sign: Clozed Sunday" : "Mochi's sign: Eat mor chikin. Leev sum for Mochi."}>
        <path className="post" d="M71 78h8v34h-8Z" />
        <path className="board" d="M5 9 144 4l2 76L8 84Z" />
        <g transform="rotate(-2 75 44)" textAnchor="middle">
          <text x="75" y={closed ? 40 : 33}>{lines[0]}</text>
          <text x="75" y={closed ? 68 : 59}>{lines[1]}</text>
          {!closed && <text className="small-paint" x="75" y="75">LEEV SUM FOR MOCHI</text>}
        </g>
      </svg>
      {closed && <p><strong>{CLOSED}</strong></p>}
    </div>
  );
}

/* ---------- Sweet tea and dragons, over whatever page is open ---------- */

type Treat = "pour" | "glass" | "dragons";
let current: { treat: Treat; id: number } | null = null; // a new id starts it over, even mid-show
let count = 0;
const listeners = new Set<() => void>();
const set = (treat: Treat | null) => {
  current = treat && { treat, id: ++count };
  listeners.forEach((tell) => tell());
};
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export function pourTea() {
  set("pour");
  capture("pour");
  say("The good stuff is home.");
}

/** Every time the water goal is reached, even right after taking a glass back. */
export function earnTea() {
  set("glass");
  capture("glass");
  say("Goal met. You've earned a Milo's.");
}

/** For adding or finishing one of the Fourth Wing books. */
export function flyover() {
  if (still()) return say("Dragons overhead. The little one is trying very hard to keep up.");
  set("dragons");
}

function firstToday(key: string, day: string) {
  try {
    if (localStorage.getItem(key) === day) return false;
    localStorage.setItem(key, day);
  } catch { /* private browsing: it may show again */ }
  return true;
}

/** The first time Books is opened each day. */
export const dailyFlyover = (day: string) => { if (firstToday("dragon-day", day)) flyover(); };

export function Treats() {
  const now = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    if (!now) return;
    const timer = setTimeout(() => set(null), now.treat === "dragons" ? 6400 : 4600);
    return () => clearTimeout(timer);
  }, [now]);
  if (!now) return null;
  const { treat, id } = now;
  return createPortal(<Fragment key={id}>{treat === "pour" ? <Pour /> : treat === "glass" ? <Glass /> : <Flyover />}</Fragment>, document.body);
}

const Pour = () => (
  <div className="tea-pour" aria-hidden>
    <svg className="tea-river" viewBox="0 0 400 40" preserveAspectRatio="none">
      <path d="M0 14q25-12 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V40H0Z" />
    </svg>
    <i className="tea-stream" />
    <svg className="tea-jug" viewBox="0 0 100 140">
      <path className="cap" d="M38 2h24v11H38Z" />
      <path className="tea" d="M40 13h20v12c0 8 28 12 28 32v70c0 7-4 11-11 11H23c-7 0-11-4-11-11V57c0-20 28-24 28-32Z" />
      <path className="grip" d="M66 44c10 3 13 8 13 18v14H66Z" />
      <path className="label" d="M12 82h76v38H12Z" />
      <text x="50" y="99" textAnchor="middle">sweet</text><text x="50" y="114" textAnchor="middle">tea</text>
    </svg>
  </div>
);

const Glass = () => (
  <svg className="tea-glass" viewBox="0 0 110 150" aria-hidden>
    <path className="straw" d="M58 60 74 4h7L66 62Z" />
    <path className="tea" d="M21 48h64l-7 92q-1 6-7 6H35q-6 0-7-6Z" />
    <path className="ice" d="m32 56 17-4 4 17-17 4ZM57 62l16 5-5 16-16-5ZM36 82l15 2-2 15-15-2Z" />
    <path className="glass-edge" d="M17 34h72l-9 106q-1 6-8 6H34q-7 0-8-6Z" />
    <g transform="translate(88 38)">
      <circle className="rind" r="17" /><circle className="lemon" r="13" />
      <path className="wedges" d="M0-12V12M-12 0H12M-8.5-8.5l17 17M8.5-8.5l-17 17" />
    </g>
  </svg>
);
