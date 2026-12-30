import { useQueryClient } from "@tanstack/react-query";
import { Flag } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useGet } from "./api";
import { type FlagBoard, shown, subscribe, waiting } from "./flags";
import { Mochi } from "./Mochi";
import { Liftoff, still } from "./Rocket";
import { ErrorText } from "./ui";

/** "Flag captured", over anything else on the screen, even an open form. */
export function FlagPopup() {
  const client = useQueryClient();
  const next = useSyncExternalStore(subscribe, waiting)[0];
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!next) return;
    client.setQueryData<FlagBoard>(["/flags"], (old) => (old && old.found > next.board.found ? old : next.board));
    box.current?.showPopover?.();
    const timer = setTimeout(shown, next.rooted ? 9000 : 5000);
    return () => clearTimeout(timer);
  }, [next, client]);
  if (!next) return null;
  const { found, total } = next.board;
  return (
    <div key={next.captured} ref={box} popover="manual" className="flag-popup" role="status">
      <small>$ flag captured</small>
      <strong>{next.captured}</strong>
      <span>{found}/{total}</span>
      {(found === 1 || next.rooted) && <p>{next.rooted ? "You have root." : "There are more."} Pet Mochi 5 times, fast.</p>}
    </div>
  );
}

const rank = (b: FlagBoard) => (b.complete ? "Root Cat" : b.found >= 10 ? "Purr-sistent Threat" : "Script Kitty");

/** Not in the menu. Five quick pets get you here. */
export function FlagsPage({ name }: { name: string }) {
  const { data, error, isFetching } = useGet<FlagBoard>("/flags");
  const [up, setUp] = useState(false);
  const complete = data?.complete;
  useEffect(() => { if (complete && !still()) setUp(true); }, [complete]);
  // Nobody hears about the hunt before the first flag, not even by guessing the address.
  const early = data?.found === 0;
  useEffect(() => { if (early && !isFetching) location.replace("#home"); }, [early, isFetching]);
  if (!data || early) return <ErrorText error={error} />;
  return (
    <>
      <section className="terminal">
        <div>
          <p>$ whoami</p>
          <h1>{rank(data)}</h1>
          <p>$ pwd</p>
          <p className="flag-count">/.mochi/flags</p>
          <p>$ ls | wc -l</p>
          <p className="flag-count">{data.found} of {data.total}</p>
          <div className="flag-bar" aria-hidden><i style={{ width: `${(data.found / data.total) * 100}%` }} /></div>
        </div>
        <Mochi outfit={complete ? "hoodie" : "shades"} />
        {data.message && (
          <div className="final-message">
            <p>$ sudo cat for_{name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_")}.txt</p>
            <strong>{data.message}</strong>
          </div>
        )}
      </section>
      <ul className="flag-list">
        {data.flags.map((f) => (
          <li key={f.hint} className={f.flag ? "card got" : "card"}>
            <Flag size={20} aria-hidden />
            <span>
              <code>{f.flag ?? "KATIE{????}"}</code>
              <small>{f.hint}</small>
              {f.bonus && <small className="bonus">Bonus, needs the Oura ring</small>}
            </span>
          </li>
        ))}
      </ul>
      {up && <Liftoff onGone={() => setUp(false)} />}
    </>
  );
}
