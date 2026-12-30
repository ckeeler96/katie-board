import { api } from "./api";

export type FlagBoard = {
  found: number; total: number; complete: boolean; message: string | null;
  flags: { flag: string | null; hint: string; bonus: boolean }[];
};
export type Captured = { captured: string; rooted: boolean; board: FlagBoard };

/** New ones wait here until the page has shown them, one at a time. */
let queue: Captured[] = [];
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
export const waiting = () => queue;
export const shown = () => { queue = queue.slice(1); tell(); };
export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

let line: Promise<unknown> = Promise.resolve(); // one after another, so two at once arrive in order
const sent = new Set<string>(); // asked once per visit, so petting Mochi all day stays quiet

/** Call when a surprise goes off. The board decides whether it's new. */
export function capture(key: string) {
  if (sent.has(key)) return;
  sent.add(key);
  line = line.then(() => api<Omit<Captured, "captured"> & { captured: string | null }>("POST", `/flags/${key}`)).then((r) => {
    if (!r.captured) return;
    queue = [...queue, { ...r, captured: r.captured }];
    tell();
  }, () => sent.delete(key)); // out of reach: it counts next time
}

let pets: number[] = [];
/** Five pets in quick succession open the scoreboard. */
export function countPet(from: Element) {
  const now = Date.now();
  pets = [...pets.filter((t) => now - t < 3000), now];
  if (pets.length < 5 || from.closest("dialog")) return; // never leave a half-filled form
  pets = [];
  location.hash = ".mochi/flags";
}
