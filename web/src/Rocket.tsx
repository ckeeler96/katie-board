import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Launch, useGet } from "./api";
import { toDay } from "./dates";
import { capture } from "./flags";
import { say } from "./toast";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const HEART = "M0 4C-5 0-5-4-2.5-4-1-4 0-3 0-2 0-3 1-4 2.5-4 5-4 5 0 0 4Z";

/** A slim two-stage rocket. The top half leaves for space; the booster comes home. */
export function Falcon() {
  return (
    <svg viewBox="0 0 40 150" aria-hidden>
      <g className="top-stage">
        <path className="hull" d="M14 34V14C14 7 17 3 20 1c3 2 6 6 6 13v20Z" />
        <path className="hull" d="M15.5 34h9v18h-9Z" />
        <path className="heart" transform="translate(20 20) scale(.95)" d={HEART} />
      </g>
      <g className="booster">
        <path className="dark" d="M15.5 52h9v11h-9Z" />
        <path className="dark" d="M11.5 63h4v4.5h-4ZM24.5 63h4v4.5h-4Z" />
        <path className="hull" d="M15.5 63h9v59h-9Z" />
        <path className="stripe" d="M15.5 72h9v3h-9ZM15.5 77h9v1.5h-9Z" />
        <path className="dark leg" d="M15.5 108l-7 17h2.5l4.5-8ZM24.5 108l7 17H29l-4.5-8Z" />
        <path className="dark" d="M16.5 122h7l1 3h-9Z" />
        <path className="flame" d="M16 125h8c1 9-2 16-4 23-2-7-5-14-4-23Z" />
      </g>
    </svg>
  );
}

/** Stands among the tulips on Home. A tap sends it up, and the booster lands back on its spot. */
export function LaunchPad() {
  const [flying, setFlying] = useState(false);
  const launch = () => {
    capture("rocket");
    if (still()) return say("Liftoff! The Falcon has landed.");
    setFlying(true);
  };
  return (
    <button
      className={flying ? "pad flying" : "pad"} aria-label="Launch the rocket" title="Launch the rocket" aria-disabled={flying}
      onClick={() => !flying && launch()}
      onAnimationEnd={(e) => {
        if (e.animationName === "top-flight") setFlying(false);
        if (e.animationName === "booster-flight") say("The Falcon has landed");
      }}
    >
      <Falcon />
    </button>
  );
}

/** Glides in once when Home opens, then rests in the sky. */
export function Concorde() {
  return (
    <svg className="concorde" viewBox="0 0 170 46" aria-hidden>
      <path className="contrail" d="M2 25H28" />
      <path className="tail" d="M34 21.5 27 5h5.5C40 10 50 17 62 20Z" />
      <path className="hull" d="M22 24.5C40 20.5 62 19.8 96 20c28 .2 48 3.5 72 11.5-18-1-40-4-72-4-30 0-58 .5-74-3Z" />
      <path className="wing" d="M38 26.5C66 24.5 100 24.5 128 27.5 108 29 96 33 80 37c-12 3-24 4.5-35 4.5-4-4-7-10-7-15Z" />
      <path className="dark" d="M50 38.5h13l-2 4H49ZM68 36h12l-2 4H67Z" />
      <path className="stripe" d="M62 22.8h64" />
      <path className="glass" d="M137 23.3l9 2.2-1 1.2-9-1.5Z" />
    </svg>
  );
}

/** When the last habit of the day is checked, a rocket crosses the whole screen, trailing hearts. */
export function useLiftoff(day: string, done: number, total: number) {
  const [up, setUp] = useState(false);
  const before = useRef({ day, done, total });
  useEffect(() => {
    const b = before.current;
    if (b.day === day && b.total === total && done > b.done && done === total) {
      capture("liftoff");
      if (!still()) setUp(true);
    }
    before.current = { day, done, total };
  }, [day, done, total]);
  return up && <Liftoff onGone={() => setUp(false)} />;
}

export function Liftoff({ onGone }: { onGone: () => void }) {
  return createPortal(
    <div className="liftoff" onAnimationEnd={(e) => e.target === e.currentTarget && onGone()}>
      <Falcon />
      {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ marginLeft: `${((i * 37) % 44) - 22}px` }} />)}
    </div>,
    document.body,
  );
}

const HOUR = 3_600_000;

const useLaunches = () =>
  useGet<{ next: Launch | null; coming: Launch[]; checking: boolean }>("/launches", {
    refetchInterval: (query) => (query.state.data?.checking ? 2000 : 5 * 60_000),
  }).data;

/** The next few SpaceX launches by day, for the calendar. Left out while only the month is known. */
export function useLaunchDays(): (Launch & { day: string })[] {
  return (useLaunches()?.coming ?? []).filter((l) => l.known_to !== "month")
    .map((l) => ({ ...l, day: l.known_to === "minute" ? toDay(new Date(l.at)) : l.at.slice(0, 10) }));
}

export function LaunchCard() {
  const data = useLaunches();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const next = data?.next;
  if (!next) return null; // nothing announced, turned off, or offline: no empty card

  const at = new Date(next.at);
  const left = at.getTime() - now;
  const days = Math.floor(left / (24 * HOUR));
  const parts: [number, string][] = [
    ...(days > 0 ? [[days, days === 1 ? "day" : "days"] as [number, string]] : []),
    [Math.floor(left / HOUR) % 24, "hours"], [Math.floor(left / 60_000) % 60, "min"],
    ...(left < HOUR ? [[Math.floor(left / 1000) % 60, "sec"] as [number, string]] : []),
  ];
  return (
    <section className="card launch-card">
      <header className="card-head">
        <h2>Next SpaceX launch</h2>
        <a href="https://www.spacex.com/launches/" target="_blank" rel="noreferrer">Watch</a>
      </header>
      <Falcon />
      <p><strong>{next.mission}</strong><small>{[next.rocket, next.place].filter(Boolean).join(" · ")}</small></p>
      {next.known_to === "minute" ? (
        <>
          <p className="countdown" role="timer">
            {left > 0 ? parts.map(([n, unit]) => <span key={unit}><b>{n}</b>{unit}</span>) : <span><b>Liftoff!</b></span>}
          </p>
          <p>{at.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
        </>
      ) : (
        <p>
          Expected {next.known_to === "day"
            ? at.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })
            : `in ${at.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}`}. No exact time yet.
        </p>
      )}
      <small>From <a href="https://thespacedevs.com" target="_blank" rel="noreferrer">The Space Devs</a>. Often moves.</small>
    </section>
  );
}
