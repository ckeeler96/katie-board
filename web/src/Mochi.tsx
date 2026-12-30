import { type ReactNode, useEffect, useRef, useState } from "react";
import { capture, countPet } from "./flags";
import { hearts } from "./hearts";
import { HolidayHat, holidayWrap } from "./Holiday";
import { useHoliday } from "./theme";
import { say } from "./toast";

type Eyes = "open" | "happy" | "asleep";

/** Mochi is solid gray from ears to tail: no stripes and no lighter patches. */
function Head({ eyes }: { eyes: Eyes }) {
  return (
    <g className="mochi-head">
      <path className="fur" d="M27 30 25 8c0-2 2-3 4-1l13 10ZM73 30l2-22c0-2-2-3-4-1L58 17Z" />
      <path className="ear" d="M30 24l-1.5-12 8 7ZM70 24l1.5-12-8 7Z" />
      <ellipse className="fur" cx="50" cy="36" rx="27" ry="22" />
      {eyes === "open" ? (
        <g className="mochi-eyes">
          <ellipse className="iris" cx="39" cy="36" rx="5" ry="5.5" /><ellipse className="iris" cx="61" cy="36" rx="5" ry="5.5" />
          <ellipse className="ink" cx="39" cy="36" rx="2.3" ry="4.3" /><ellipse className="ink" cx="61" cy="36" rx="2.3" ry="4.3" />
          <circle className="glint" cx="40.5" cy="34" r="1.3" /><circle className="glint" cx="62.5" cy="34" r="1.3" />
        </g>
      ) : (
        <path className="line" d={eyes === "happy" ? "M34 38q5-6 10 0M56 38q5-6 10 0" : "M34 36q5 5 10 0M56 36q5 5 10 0"} />
      )}
      <path className="nose" d="M47 42h6l-3 3.5Z" />
      <path className="line thin" d="M50 45.5V48M50 48q-3 3-6 1M50 48q3 3 6 1M35 45l-13-2M35 48l-13 2M65 45l13-2M65 48l13 2" />
    </g>
  );
}

const Bow = () => <path className="ribbon" d="M50 61c-4-5-12-7-13-3s3 9 13 5c10 4 14-1 13-5s-9-2-13 3Z" />;

export type Outfit = "helmet" | "shades" | "glasses" | "scarf" | "chef" | "spa" | "cross" | "hoodie" | "rider";

/** These come with something on her head already, or are best left alone. */
const NO_HAT: (Outfit | undefined)[] = ["helmet", "chef", "spa", "hoodie", "rider", "cross"];

/** Drawn over Mochi once the rest of her is there. */
const outfits: Record<Outfit, ReactNode> = {
  helmet: (
    <>
      <path className="suit" d="M29 105C24 80 36 60 50 60s26 20 21 45Z" />
      <ellipse className="suit" cx="41" cy="104" rx="8.5" ry="5" /><ellipse className="suit" cx="59" cy="104" rx="8.5" ry="5" />
      <path className="patch" d="M50 90c-8-5-9-12-4-12 2 0 4 1 4 3 0-2 2-3 4-3 5 0 4 7-4 12Z" />
    </>
  ),
  shades: <path className="dark" d="M29 30h42v3h-2c0 8-3 11-8.5 11s-8-3-8.5-9h-4c-.5 6-3 9-8.5 9S31 41 31 33h-2Z" />,
  glasses: <><circle className="rim" cx="39" cy="36" r="8.5" /><circle className="rim" cx="61" cy="36" r="8.5" /><path className="rim" d="M47.5 35q2.5-2 5 0" /></>,
  spa: (
    <>
      <path className="towel" d="M25 27C24 8 34-4 50-5c16 1 26 13 25 32-15-9-35-9-50 0Z" /><path className="towel" d="M44 0c8 3 14 9 15 17-8-3-14-9-15-17Z" />
      <circle className="cucumber" cx="39" cy="36" r="7.5" /><circle className="cucumber" cx="61" cy="36" r="7.5" />
      <path className="seeds" d="M39 31v2M39 39v2M34 36h2M42 36h2M61 31v2M61 39v2M56 36h2M64 36h2" />
    </>
  ),
  hoodie: (
    <>
      <path className="hoodie" d="M26 106C18 74 33 57 50 57s32 17 24 49Z" />
      <path className="hoodie" d="M22 40C16 12 34 4 50 4s34 8 28 36c-2 14-10 23-28 23S24 54 22 40Z" />
      <path className="string" d="M43 61v15M57 61v15" /><path className="terminal-ink" d="M40 86l6 4-6 4M50 95h10" />
    </>
  ),
  rider: (
    <>
      <path className="hoodie" d="M27 106C20 76 34 57 50 57s30 19 23 49Z" />
      <ellipse className="hoodie" cx="41" cy="104" rx="8.5" ry="5" /><ellipse className="hoodie" cx="59" cy="104" rx="8.5" ry="5" />
      <path className="strap" d="M35 64l28 34M65 64L37 98" /><circle className="gold" cx="50" cy="81" r="5" />
    </>
  ),
  cross: <path className="gold" d="M48.4 68h3.2v4.6h4.4v3.2h-4.4v9.2h-3.2v-9.2H44v-3.2h4.4Z" />,
  scarf: <><path className="ribbon" d="M57 62l12 3-2 24-10-2Z" /><path className="ribbon" d="M27 53c12 9 34 9 46 0 3 5 2 9-2 11-12 6-30 6-42 0-4-2-5-6-2-11Z" /></>,
  chef: <><path className="hat" d="M35 17c-9-3-9-17 2-18 3-11 23-11 26 0 11 1 11 15 2 18Z" /><path className="hat" d="M35 14h30v7q-15-4-30 0Z" /></>,
};

export function Sitting({ eyes, outfit }: { eyes: Eyes; outfit?: Outfit }) {
  const inSpace = outfit === "helmet";
  const hooded = outfit === "hoodie";
  const riding = outfit === "rider";
  const holiday = useHoliday();
  const wrap = holiday && !outfit && holidayWrap(holiday);
  return (
    <svg viewBox="0 0 112 112" aria-hidden>
      <g className="mochi-tail">
        <path className="tail-edge" d="M70 100c22 4 34-10 28-24-3-7-10-6-10 0" />
        <path className="tail-fur" d="M70 100c22 4 34-10 28-24-3-7-10-6-10 0" />
      </g>
      <path className="fur" d="M27 106C20 76 34 55 50 55s30 21 23 51Z" />
      <ellipse className="fur" cx="41" cy="104" rx="8.5" ry="5" /><ellipse className="fur" cx="59" cy="104" rx="8.5" ry="5" />
      {inSpace && outfits.helmet}
      {hooded && outfits.hoodie}
      {riding && outfits.rider}
      <Head eyes={eyes} />
      {inSpace
        ? <><circle className="visor" cx="50" cy="33" r="34" /><path className="shine" d="M27 24q5-10 14-14" /><rect className="suit" x="31" y="61" width="38" height="8" rx="4" /></>
        : outfit !== "scarf" && !hooded && !riding && !wrap && <Bow />}
      {wrap}
      {hooded && outfits.shades}
      {riding && (
        <g className="goggles">
          <path className="band" d="M24 27C34 15 66 15 76 27l-1 5C64 21 36 21 25 32Z" />
          <circle cx="40" cy="20.5" r="7.5" /><circle cx="60" cy="20.5" r="7.5" />
        </g>
      )}
      {outfit && !inSpace && !hooded && !riding && outfits[outfit]}
      {holiday && !NO_HAT.includes(outfit) && <HolidayHat holiday={holiday} />}
    </svg>
  );
}

/** Curled up with the tail around the front. */
export function MochiAsleep() {
  const holiday = useHoliday();
  return (
    <svg className="mochi mochi-asleep" viewBox="0 0 136 84" aria-hidden>
      <path className="fur mochi-breath" d="M34 80C28 44 60 26 88 30c30 4 44 26 38 50Z" />
      <path className="tail-edge" d="M122 72C108 82 84 80 62 77" /><path className="tail-fur" d="M122 72C108 82 84 80 62 77" />
      <g transform="translate(-10 20)"><Head eyes="asleep" />{holiday && <HolidayHat holiday={holiday} />}</g>
      <text className="zzz" x="66" y="22">z</text><text className="zzz" x="76" y="12">z</text>
    </svg>
  );
}

/** Looks over the top edge of a card. */
export function MochiPeeking({ eyes = "open" }: { eyes?: Eyes }) {
  const holiday = useHoliday();
  return (
    <svg className="mochi mochi-peeking" viewBox="14 0 72 62" aria-hidden>
      <Head eyes={eyes} />
      {holiday && <HolidayHat holiday={holiday} />}
      <ellipse className="fur" cx="30" cy="59" rx="8" ry="5.5" /><ellipse className="fur" cx="70" cy="59" rx="8" ry="5.5" />
    </svg>
  );
}

/** Stuck in the grass beside Mochi when it rains or snows where Katie is. */
const Umbrella = () => (
  <svg className="umbrella" viewBox="0 0 120 120" aria-hidden>
    <path className="pole" d="M60 12v96q0 8 8 8t8-7" />
    <path className="canopy" d="M4 58C8 24 34 10 60 10s52 14 56 48q-9-9-18.5 0-9.5-9-18.5 0Q69 49 60 58q-9-9-19 0-9-9-18.5 0Q13 49 4 58Z" />
    <path className="panels" d="M41 58C41 34 50 18 60 10c10 8 19 24 19 48" />
  </svg>
);

const THANKS = ["Purrrr…", "Mochi gives you a slow blink", "My pleasure", "Mochi would like a treat", "Mochi headbutts your hand", "Mrrp!"];

/** Mochi likes being petted, wherever she is and whatever she's wearing. */
function Pet({ className = "", flag, children }: { className?: string; flag?: string; children: (happy: boolean) => ReactNode }) {
  const [happy, setHappy] = useState(false);
  const pets = useRef(0);
  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), 2500);
    return () => clearTimeout(timer);
  }, [happy]);
  return (
    <button
      type="button" className={`pet ${className}${happy ? " happy" : ""}`} aria-label="Pet Mochi" title="Pet Mochi"
      onClick={(e) => {
        hearts(e.currentTarget);
        const thanks = THANKS[pets.current++ % THANKS.length];
        say(thanks);
        capture("pet");
        if (thanks === "My pleasure") capture("pleasure");
        if (flag) capture(flag);
        countPet(e.currentTarget);
        setHappy(true);
      }}
    >
      {children(happy)}
    </button>
  );
}

/** Sits in the tulips by day and naps there at night. Likes being petted at any hour. */
export function Mochi(props: { night?: boolean; umbrella?: boolean; outfit?: Outfit; className?: string; flag?: string }) {
  // What makes this one special: where she is, that she's asleep, or what she has on.
  const flag = props.flag ?? (props.night ? "nap" : props.outfit ? "dressed" : undefined);
  return (
    <Pet className={props.className} flag={flag}>
      {(happy) => (
        <>
          {props.umbrella && <Umbrella />}
          {props.night && !happy ? <MochiAsleep /> : <span className="mochi"><Sitting eyes={happy ? "happy" : "open"} outfit={props.outfit} /></span>}
        </>
      )}
    </Pet>
  );
}

/** For the Bible: beside a wooden cross with a few tulips at its foot. */
export const MochiAtCross = () => (
  <Pet className="at-cross" flag="cross">
    {(happy) => (
      <>
        <svg className="wooden-cross" viewBox="0 0 84 112" aria-hidden>
          <path className="wood" d="M37 6h12v24h23v12H49v64H37V42H14V30h23Z" />
          <path className="grain" d="M41 12v13M45 48v22M41 62v30M20 35h12M54 37h12" />
          <path className="mound" d="M4 110C14 97 30 93 43 93s29 4 38 17Z" />
          <path className="stem" d="M22 104V90M64 104V88M32 104v-9" />
          <path className="tone-1" d="M17 82l3 3 2-4 2 4 3-3c1 6-1 10-5 10s-6-4-5-10Z" />
          <path className="tone-3" d="M59 80l3 3 2-4 2 4 3-3c1 6-1 10-5 10s-6-4-5-10Z" />
          <path className="tone-2" d="M28 88l2.5 2.5 1.5-3 1.5 3 2.5-2.5c1 5-1 8-4 8s-5-3-4-8Z" />
        </svg>
        <span className="mochi"><Sitting eyes={happy ? "happy" : "open"} outfit="cross" /></span>
      </>
    )}
  </Pet>
);

/** Keeps an eye on things from behind a card. */
export const MochiOverEdge = () => <Pet className="over-edge" flag="peek">{(happy) => <MochiPeeking eyes={happy ? "happy" : "open"} />}</Pet>;
