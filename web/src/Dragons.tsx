import { useEffect, useRef, useState } from "react";
import { hearts } from "./hearts";
import { Sitting } from "./Mochi";
import { say } from "./toast";

/* For someone who loves Fourth Wing. All drawn here; nothing is looked up. */

const TITLE = /^\s*(fourth wing|iron flame|onyx storm)\b/i;
/** Other books share these names, so an author who isn't Yarros rules it out. */
export const isDragonBook = ({ title, author }: { title: string; author: string }) =>
  TITLE.test(title) && (!author.trim() || /yarros/i.test(author));

const WING = "M246 124C238 74 196 24 118 4c20 22 24 42 14 62 20-6 36 4 36 26 18-10 36 0 40 28Z";
const BONES = "M246 124C228 78 186 34 118 4M240 112C206 84 172 70 132 66M242 118C216 104 194 96 168 92";

/** Flying to the right. The big one ends in a spiked club, the little one in feathers. */
function Dragon({ small }: { small?: boolean }) {
  return (
    <svg className={small ? "dragon golden" : "dragon"} viewBox="0 -70 400 270">
      <g transform="translate(34 6)"><path className="far wing" d={WING} /></g>
      {small
        ? <path className="plume" d="M34 126C16 128 4 118 0 104c12 2 18 6 22 10-6-10-6-20-2-28 10 8 14 20 18 34Z" />
        : <path className="scales" d="M22 98l5 11 11-5-5 11 11 5-11 5 5 11-11-5-5 11-5-11-11 5 5-11-11-5 11-5-5-11 11 5Z" />}
      <path className="scales" d="M190 146l-26 24-20 2 8 6 24 0 34-24ZM262 150l-10 26-16 8 9 5 20-4 20-32Z" />
      <path className="scales" d="M328 74C318 62 306 56 292 54c12 8 20 18 26 32ZM344 70C338 56 328 46 314 42c10 10 14 20 18 32Z" />
      <path className="scales" d="M26 118C62 148 104 146 142 128 180 108 226 106 258 112c26 4 42-10 54-26 10-14 26-20 40-14l32 14c6 4 4 9-3 10l-29 3c-10 2-14 9-19 20-11 25-34 41-66 43-48 3-86-4-120-12-46 10-94-2-121-32Z" />
      <path className="spikes" d="M150 124l2-13 11 8ZM176 114l3-13 11 9ZM272 111l3-13 10 8ZM294 101l0-13 11 5Z" />
      <path className="belly" d="M330 118c-10 24-32 38-62 40-40 2-74-2-104-9 40 3 72 3 100-2 32-4 52-14 66-29Z" />
      <ellipse className="eye" cx="350" cy="82" rx="4.4" ry="3" />
      {!small && <svg className="mochi" x="196" y="24" width="96" height="96" viewBox="0 0 112 112"><Sitting eyes="open" outfit="rider" /></svg>}
      <g><path className="wing" d={WING} /><path className="bones" d={BONES} /></g>
    </svg>
  );
}

/** Across the whole screen: one enormous, and one trying very hard to keep up. */
export const Flyover = () => (
  <div className="flyover" aria-hidden>
    <div className="flight-path"><Dragon /></div>
    <div className="flight-path late"><Dragon small /></div>
  </div>
);

const WORDS = ["She nearly took off that time", "The little one would like a snack", "She's been practicing", "She thinks she's enormous"];

/** Sits beside Mochi on the shelf. A tap has her try to fly, and petting Mochi does too. */
export function LittleDragon() {
  const [happy, setHappy] = useState(false);
  const taps = useRef(0);
  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), 2000);
    return () => clearTimeout(timer);
  }, [happy]);
  return (
    <button
      type="button" className={`little-dragon golden${happy ? " happy" : ""}`} aria-label="Pet the little dragon" title="Pet the little dragon"
      onClick={(e) => {
        hearts(e.currentTarget);
        say(WORDS[taps.current++ % WORDS.length]);
        setHappy(true);
      }}
    >
      <svg viewBox="0 0 84 96" aria-hidden>
        <path className="plume" d="M56 84c12 4 20-2 20-12 0-6-3-10-7-12 0 5-2 8-5 10 1-5 0-9-3-12-3 8-4 16-9 20Z" />
        <path className="wing left" d="M24 56C14 48 6 38 4 26c6 5 10 6 14 5 0 6 3 9 8 9 0 5 2 8 5 9Z" />
        <path className="wing right" d="M52 56c8-6 14-16 16-28-5 5-9 6-13 5 0 6-3 9-8 9 0 5-1 8-3 9Z" />
        <path className="scales" d="M22 90C16 68 26 50 38 50s22 18 16 40Z" />
        <path className="belly" d="M30 88c-4-14 1-28 8-28s12 14 8 28Z" />
        <ellipse className="scales" cx="30" cy="90" rx="7" ry="4" /><ellipse className="scales" cx="46" cy="90" rx="7" ry="4" />
        <path className="horn" d="M24 20C18 14 17 8 19 2c5 3 9 8 11 14ZM52 20c6-6 7-12 5-18-5 3-9 8-11 14Z" />
        <path className="scales" d="M38 12c13 0 21 8 21 18 0 7-4 11-8 14-3 6-8 9-13 9s-10-3-13-9c-4-3-8-7-8-14 0-10 8-18 21-18Z" />
        <g className="little-eyes">
          <circle className="eye" cx="29" cy="30" r="4.6" /><circle className="eye" cx="47" cy="30" r="4.6" />
          <circle className="glint" cx="30.6" cy="28.4" r="1.5" /><circle className="glint" cx="48.6" cy="28.4" r="1.5" />
        </g>
        <path className="smile" d="M34 43q4 3 8 0M35.5 38v.6M40.5 38v.6" />
      </svg>
    </button>
  );
}
