import { BookOpen, ChevronLeft, ChevronRight, Luggage, Plane, Plus } from "lucide-react";
import { useState } from "react";
import {
  type CalendarItem, type EventItem, type EventRecord, type Occurrence, type Recurrence, useGet, useSave,
} from "./api";
import { addDays, clock, covers, dayRange, format, longDay, toDate, toDay } from "./dates";
import { Check, DeleteButton, Dialog, ErrorText, Field, Form } from "./ui";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const COLORS = ["#2f7d5b", "#c2542d", "#8a4a9e", "#2f6db3", "#b3862b", "#b83b63"];

/* ---------- Opening things from any page ---------- */

type DialogState = {
  target: { item: EventItem } | { day: string } | null;
  add: (day: string) => void;
  open: (item: CalendarItem) => void;
  close: () => void;
};

export function useItemDialog(): DialogState {
  const [target, setTarget] = useState<DialogState["target"]>(null);
  return {
    target,
    add: (day) => setTarget({ day }),
    open: (item) => {
      if (item.type === "event") setTarget({ item });
      else location.hash = item.type === "reading" ? "bible" : "travel";
    },
    close: () => setTarget(null),
  };
}

export function ItemDialog({ state }: { state: DialogState }) {
  if (!state.target) return null;
  if ("day" in state.target) return <EventForm title="New event" initial={blank(state.target.day)} onClose={state.close} />;
  return <EditEvent item={state.target.item} onClose={state.close} />;
}

export function ItemRow(props: { item: CalendarItem; when?: string; onOpen: (item: CalendarItem) => void }) {
  const { item } = props;
  const Icon = { trip: Luggage, flight: Plane, reading: BookOpen, event: null }[item.type];
  const time = item.all_day
    ? item.start.slice(0, 10) === item.end.slice(0, 10) ? "All day" : dayRange(item.start, item.end)
    : `${clock(item.start)} – ${clock(item.end)}`;
  return (
    <li>
      <button className="item" onClick={() => props.onOpen(item)}>
        <i className={`dot ${item.type}`} style={dotColor(item)}>{Icon && <Icon size={13} aria-hidden />}</i>
        <span>
          <strong className={item.type === "reading" && item.done ? "done" : ""}>{item.title}</strong>
          <small>
            {[props.when, time, item.type === "event" && item.location, item.type === "flight" && "local times"].filter(Boolean).join(" · ")}
          </small>
        </span>
      </button>
    </li>
  );
}

const dotColor = (item: CalendarItem) =>
  item.type === "event" ? { background: item.color ?? COLORS[0] } : undefined;

/* ---------- Month page ---------- */

export function CalendarPage({ today }: { today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const dialog = useItemDialog();

  const firstOfMonth = `${month}-01`;
  const first = addDays(firstOfMonth, -toDate(firstOfMonth).getDay()); // weeks start on Sunday
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const weeks = days[35].startsWith(month) ? 6 : 5;
  const shown = days.slice(0, weeks * 7);
  const items = useGet<CalendarItem[]>(`/calendar?from=${first}&to=${days[41]}`);
  const on = (d: string) => (items.data ?? []).filter((i) => covers(i, d));

  const move = (months: number) => {
    const d = toDate(firstOfMonth);
    d.setMonth(d.getMonth() + months);
    const next = toDay(d).slice(0, 7);
    setMonth(next);
    setDay(today.startsWith(next) ? today : `${next}-01`);
  };

  return (
    <>
      <header className="page-head">
        <h1>{format(firstOfMonth, { month: "long", year: "numeric" })}</h1>
        <div className="row">
          <button className="icon-button" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft /></button>
          <button className="button small" onClick={() => { setMonth(today.slice(0, 7)); setDay(today); }}>Today</button>
          <button className="icon-button" aria-label="Next month" onClick={() => move(1)}><ChevronRight /></button>
        </div>
        <button className="button primary push" onClick={() => dialog.add(day)}><Plus size={18} /> Event</button>
      </header>
      <ErrorText error={items.error} />
      <div className="calendar-layout">
        <div className="month">
          {[6, 0, 1, 2, 3, 4, 5].map((d) => <b key={d}>{WEEKDAYS[d]}</b>)}
          {shown.map((d) => {
            const found = on(d);
            const label = `${longDay(d)}, ${found.length} ${found.length === 1 ? "item" : "items"}`;
            return (
              <button
                key={d}
                className={`cell${d.startsWith(month) ? "" : " outside"}`}
                aria-label={label}
                aria-pressed={d === day}
                aria-current={d === today ? "date" : undefined}
                onClick={() => setDay(d)}
                onDoubleClick={() => dialog.add(d)}
              >
                <span className="number">{Number(d.slice(8))}</span>
                {found.slice(0, found.length > 4 ? 3 : 4).map((i, n) => (
                  <span key={n} className={`chip ${i.type}${i.type === "reading" && i.done ? " done" : ""}`}>
                    <i className={`dot ${i.type}`} style={dotColor(i)} />
                    <span>{i.title}</span>
                  </span>
                ))}
                {found.length > 4 && <small>+{found.length - 3} more</small>}
              </button>
            );
          })}
        </div>
        <section className="card day-panel">
          <h2>{longDay(day)}</h2>
          {items.data && !on(day).length && <p className="muted">Nothing planned.</p>}
          <ul className="list">
            {on(day).map((i, n) => <ItemRow key={n} item={i} onOpen={dialog.open} />)}
          </ul>
          <button className="button" onClick={() => dialog.add(day)}><Plus size={16} /> Add to this day</button>
        </section>
      </div>
      <ItemDialog state={dialog} />
    </>
  );
}

/* ---------- Event editing ---------- */

function blank(day: string): Occurrence {
  return {
    title: "", notes: "", location: "", color: COLORS[0], all_day: false,
    start: `${day}T09:00`, end: `${day}T10:00`,
  };
}

function EditEvent({ item, onClose }: { item: EventItem; onClose: () => void }) {
  const [scope, setScope] = useState<"once" | "series" | null>(item.repeats ? null : "series");
  const series = useGet<EventRecord>(`/events/${item.id}`, { enabled: scope === "series" });

  if (scope === null)
    return (
      <Dialog title={item.title} onClose={onClose}>
        <p>This event repeats. What would you like to change?</p>
        <div className="stack">
          <button className="button" onClick={() => setScope("once")}>Only {longDay(item.start)}</button>
          <button className="button" onClick={() => setScope("series")}>Every date</button>
        </div>
      </Dialog>
    );
  if (scope === "once") return <EventForm title="Edit this date" initial={item} once={item} onClose={onClose} />;
  // Wait for a fresh copy: an earlier one may predate the last change.
  if (!series.data || !series.isFetchedAfterMount)
    return <Dialog title={item.title} onClose={onClose}><ErrorText error={series.error} /></Dialog>;
  return (
    <EventForm title="Edit event" initial={series.data} series={series.data} onClose={onClose} />
  );
}

type Ends = "never" | "date" | "count";

function EventForm(props: {
  title: string;
  initial: Occurrence;
  series?: EventRecord;
  once?: EventItem;
  onClose: () => void;
}) {
  const { initial, series, once } = props;
  const old = series?.recurrence;
  const [form, setForm] = useState({
    title: initial.title, notes: initial.notes, location: initial.location,
    color: initial.color ?? COLORS[0], all_day: initial.all_day,
  });
  const [startDay, setStartDay] = useState(initial.start.slice(0, 10));
  const [endDay, setEndDay] = useState(initial.end.slice(0, 10));
  const [startTime, setStartTime] = useState(initial.all_day ? "09:00" : initial.start.slice(11, 16));
  const [endTime, setEndTime] = useState(initial.all_day ? "10:00" : initial.end.slice(11, 16));
  const [freq, setFreq] = useState<Recurrence["freq"] | "">(old?.freq ?? "");
  const [interval, setInterval] = useState(old?.interval ?? 1);
  const [weekdays, setWeekdays] = useState(old?.weekdays ?? []);
  const [ends, setEnds] = useState<Ends>(old?.until ? "date" : old?.count ? "count" : "never");
  const [until, setUntil] = useState(old?.until ?? addDays(initial.start, 90));
  const [count, setCount] = useState(old?.count ?? 10);
  const save = useSave(props.onClose);

  const set = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });
  const weekday = (toDate(startDay).getDay() + 6) % 7; // 0 = Monday, as the server counts
  const chosen = [...new Set([weekday, ...weekdays])].sort();

  const changeStartDay = (day: string) => {
    if (!day) return;
    // Keep the event the same length when it moves.
    const length = Math.round((toDate(endDay).getTime() - toDate(startDay).getTime()) / 86_400_000);
    setStartDay(day);
    setEndDay(addDays(day, length));
    setWeekdays(weekdays.filter((d) => d !== weekday));
  };

  const submit = () => {
    const body = {
      ...form,
      start: `${startDay}T${form.all_day ? "00:00" : startTime}`,
      end: `${endDay}T${form.all_day ? "00:00" : endTime}`,
    };
    if (once)
      return save.mutate({ method: "PUT", path: `/events/${once.id}/occurrences/${once.occurrence}`, body });
    const recurrence = freq
      ? {
          freq,
          interval,
          weekdays: freq === "weekly" ? chosen : [],
          until: ends === "date" ? until : null,
          count: ends === "count" ? count : null,
        }
      : null;
    save.mutate({
      method: series ? "PUT" : "POST",
      path: series ? `/events/${series.id}` : "/events",
      body: { ...body, recurrence },
    });
  };

  const unit = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };
  return (
    <Dialog title={props.title} onClose={props.onClose}>
      <Form
        submit="Save"
        busy={save.isPending}
        error={save.error}
        onSubmit={submit}
        extra={
          (series || once) && (
            <DeleteButton
              label={once ? "Remove this date" : "Delete"}
              busy={save.isPending}
              question={once ? `Remove “${once.title}” on ${longDay(once.start)}?`
                : `Delete “${initial.title}”${old ? " and every repeat" : ""}?`}
              onDelete={() =>
                save.mutate({
                  method: "DELETE",
                  path: once ? `/events/${once.id}/occurrences/${once.occurrence}` : `/events/${series!.id}`,
                })
              }
            />
          )
        }
      >
        <Field label="Title">
          <input required autoFocus maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <label className="row">
          <Check label="All day" checked={form.all_day} onChange={() => set({ all_day: !form.all_day })} /> All day
        </label>
        <div className="pair">
          <Field label="Starts">
            <input type="date" required value={startDay} onChange={(e) => changeStartDay(e.target.value)} />
          </Field>
          {!form.all_day && (
            <Field label="At">
              <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
          )}
        </div>
        <div className="pair">
          <Field label="Ends">
            <input type="date" required min={startDay} value={endDay} onChange={(e) => setEndDay(e.target.value)} />
          </Field>
          {!form.all_day && (
            <Field label="At">
              <input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
          )}
        </div>
        {!once && (
          <>
            <div className="pair">
              <Field
                label="Repeats"
                hint={freq === "monthly" && Number(startDay.slice(8)) > 28
                  ? `Months without a ${Number(startDay.slice(8))}${ordinal(Number(startDay.slice(8)))} are skipped.` : undefined}
              >
                <select value={freq} onChange={(e) => setFreq(e.target.value as Recurrence["freq"] | "")}>
                  <option value="">Never</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </Field>
              {freq && (
                <Field label={`Every … ${unit[freq]}${interval === 1 ? "" : "s"}`}>
                  <input
                    type="number" required min={1} max={99} value={interval || ""}
                    onChange={(e) => setInterval(Number(e.target.value))}
                  />
                </Field>
              )}
            </div>
            {freq === "weekly" && (
              <div className="row wrap" role="group" aria-label="On these days">
                {[6, 0, 1, 2, 3, 4, 5].map((d) => (
                  <button
                    key={d} type="button" className="bubble" aria-pressed={chosen.includes(d)} disabled={d === weekday}
                    onClick={() => setWeekdays(chosen.includes(d) ? chosen.filter((x) => x !== d) : [...chosen, d])}
                  >
                    {WEEKDAYS[d]}
                  </button>
                ))}
              </div>
            )}
            {freq && (
              <div className="pair">
                <Field label="Stops">
                  <select value={ends} onChange={(e) => setEnds(e.target.value as Ends)}>
                    <option value="never">Never</option>
                    <option value="date">On a date</option>
                    <option value="count">After a number of times</option>
                  </select>
                </Field>
                {ends === "date" && (
                  <Field label="Last day">
                    <input type="date" required min={startDay} value={until} onChange={(e) => setUntil(e.target.value)} />
                  </Field>
                )}
                {ends === "count" && (
                  <Field label="Times">
                    <input
                      type="number" required min={1} max={1000} value={count || ""}
                      onChange={(e) => setCount(Number(e.target.value))}
                    />
                  </Field>
                )}
              </div>
            )}
          </>
        )}
        <Field label="Where">
          <input value={form.location} onChange={(e) => set({ location: e.target.value })} />
        </Field>
        <Field label="Notes">
          <textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        <fieldset className="colors">
          <legend>Color</legend>
          {COLORS.map((c, i) => (
            <input
              key={c} type="radio" name="color" aria-label={`Color ${i + 1}`} style={{ background: c }}
              checked={form.color === c} onChange={() => set({ color: c })}
            />
          ))}
        </fieldset>
      </Form>
    </Dialog>
  );
}

const ordinal = (n: number) => (n === 31 ? "st" : "th");
