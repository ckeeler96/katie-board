import { useEffect, useRef, useState } from "react";
import { hearts } from "./hearts";
import { say } from "./toast";

type Eyes = "open" | "happy" | "asleep";

/** Mochi is a gray tabby: the M on the forehead, striped cheeks and tail, and a white chin. */
function Head({ eyes }: { eyes: Eyes }) {
  return (
    <g className="mochi-head">
      <path className="fur" d="M27 30 25 8c0-2 2-3 4-1l13 10ZM73 30l2-22c0-2-2-3-4-1L58 17Z" />
      <path className="ear" d="M30 24l-1.5-12 8 7ZM70 24l1.5-12-8 7Z" />
      <ellipse className="fur" cx="50" cy="36" rx="27" ry="22" />
      <path className="stripes" d="M41 24l2-7 7 6 7-6 2 7M50 23v-6M24 33l9 1.5M24 40l9-.5M76 33l-9 1.5M76 40l-9-.5" />
      <ellipse className="white" cx="44.5" cy="46" rx="7.5" ry="6" /><ellipse className="white" cx="55.5" cy="46" rx="7.5" ry="6" />
      <path className="white" d="M44 49h12c0 5-3 7.5-6 7.5S44 54 44 49Z" />
      {eyes === "open" ? (
        <g className="mochi-eyes">
          <ellipse className="iris" cx="39" cy="36" rx="5" ry="5.5" /><ellipse className="iris" cx="61" cy="36" rx="5" ry="5.5" />
          <ellipse className="ink" cx="39" cy="36" rx="2.3" ry="4.3" /><ellipse className="ink" cx="61" cy="36" rx="2.3" ry="4.3" />
          <circle className="white" cx="40.5" cy="34" r="1.3" /><circle className="white" cx="62.5" cy="34" r="1.3" />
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

function Sitting({ eyes }: { eyes: Eyes }) {
  return (
    <svg viewBox="0 0 112 112" aria-hidden>
      <g className="mochi-tail">
        <path className="tail-fur" d="M70 100c22 4 34-10 28-24-3-7-10-6-10 0" />
        <path className="tail-stripes" d="M70 100c22 4 34-10 28-24-3-7-10-6-10 0" />
      </g>
      <path className="fur" d="M27 106C20 76 34 55 50 55s30 21 23 51Z" />
      <path className="stripes" d="M27 80l9 2M26 89l9 1M73 80l-9 2M74 89l-9 1M31 71l8 3M69 71l-8 3" />
      <path className="white" d="M42 60h16c3 12 1 24-8 28-9-4-11-16-8-28Z" />
      <ellipse className="white" cx="41" cy="104" rx="8.5" ry="5" /><ellipse className="white" cx="59" cy="104" rx="8.5" ry="5" />
      <Head eyes={eyes} /><Bow />
    </svg>
  );
}

/** Curled up with the tail around the front. */
export function MochiAsleep() {
  return (
    <svg className="mochi mochi-asleep" viewBox="0 0 136 84" aria-hidden>
      <path className="fur mochi-breath" d="M34 80C28 44 60 26 88 30c30 4 44 26 38 50Z" />
      <path className="stripes" d="M78 31l-2 11M91 31v11M104 35l-3 10M115 43l-6 8M122 54l-8 5" />
      <path className="tail-fur" d="M122 72C108 82 84 80 62 77" /><path className="tail-stripes" d="M122 72C108 82 84 80 62 77" />
      <g transform="translate(-10 20)"><Head eyes="asleep" /></g>
      <text className="zzz" x="66" y="22">z</text><text className="zzz" x="76" y="12">z</text>
    </svg>
  );
}

/** Looks over the top of the login card. */
export function MochiPeeking() {
  return (
    <svg className="mochi mochi-peeking" viewBox="14 0 72 62" aria-hidden>
      <Head eyes="open" />
      <ellipse className="white" cx="30" cy="59" rx="8" ry="5.5" /><ellipse className="white" cx="70" cy="59" rx="8" ry="5.5" />
    </svg>
  );
}

const THANKS = ["Purrrr…", "Mochi gives you a slow blink", "Mochi would like a treat", "Mochi headbutts your hand", "Mrrp!"];

/** Sits in the tulips by day and naps there at night. Likes being petted at any hour. */
export function Mochi({ night }: { night: boolean }) {
  const [happy, setHappy] = useState(false);
  const pets = useRef(0);
  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), 2500);
    return () => clearTimeout(timer);
  }, [happy]);
  return (
    <button
      className={`pet${happy ? " happy" : ""}`} aria-label="Pet Mochi" title="Pet Mochi"
      onClick={(e) => {
        hearts(e.currentTarget);
        say(THANKS[pets.current++ % THANKS.length]);
        setHappy(true);
      }}
    >
      {night && !happy ? <MochiAsleep /> : <span className="mochi"><Sitting eyes={happy ? "happy" : "open"} /></span>}
    </button>
  );
}
