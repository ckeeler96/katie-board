import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { type CalendarItem, type Groceries, type Plan, type PlannedMeal, type TravelMap, useGet } from "./api";
import { ReadingList } from "./Bible";
import { ItemDialog, ItemRow, useItemDialog } from "./Calendar";
import { addDays, covers, dayRange, longDay, shortDay } from "./dates";
import { mealDetail, slots } from "./Meals";
import { ErrorText } from "./ui";

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The sun crosses the hills from 6 am to 9 pm; the moon is out the rest of the time. */
function Sky({ now }: { now: Date }) {
  const hour = now.getHours() + now.getMinutes() / 60;
  const day = (hour - 6) / 15;
  const isDay = day >= 0 && day <= 1;
  const t = isDay ? day : ((hour + 3) % 24) / 9;
  const x = 40 + t * 320;
  const y = 118 - Math.sin(t * Math.PI) * 84;
  return (
    <svg className={isDay ? "sky" : "sky night"} viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <circle className="orb" cx={x} cy={y} r="19" />
      <path className="hill-back" d="M0 112C60 78 118 84 176 104s128 22 224-18v64H0z" />
      <path className="hill-front" d="M0 128c70-22 132-10 200 2s136 2 200-20v40H0z" />
    </svg>
  );
}

export function HomePage({ name, today }: { name: string; today: string }) {
  const now = useNow();
  const calendar = useGet<CalendarItem[]>(`/calendar?from=${today}&to=${addDays(today, 14)}`);
  const plans = useGet<Plan[]>("/bible/plans");
  const travel = useGet<TravelMap>("/travel/map");
  const meals = useGet<PlannedMeal[]>(`/meal-plan?from=${today}&to=${today}`);
  const groceries = useGet<Groceries>("/groceries");
  const dialog = useItemDialog();

  const hour = now.getHours();
  const greeting = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening";
  const items = (calendar.data ?? []).filter((i) => i.type !== "reading");
  const todays = items.filter((i) => covers(i, today));
  const later = items.filter((i) => !covers(i, today)).slice(0, 6);
  const trip = travel.data?.next_trip;
  const toBuy = groceries.data?.items.filter((i) => !i.checked_at).length;

  return (
    <>
      <section className="hero">
        <div>
          <h1>{greeting}, {name}</h1>
          <p>{longDay(today)}</p>
        </div>
        <Sky now={now} />
      </section>
      <ErrorText error={calendar.error ?? plans.error ?? travel.error ?? meals.error ?? groceries.error} />
      <div className="home-grid">
        <section className="card">
          <header className="card-head">
            <h2>Today</h2>
            <button className="button small" onClick={() => dialog.add(today)}><Plus size={16} /> Event</button>
          </header>
          {calendar.data && !todays.length && <p className="muted">Nothing on the calendar today.</p>}
          <ul className="list">{todays.map((i) => <ItemRow key={key(i)} item={i} onOpen={dialog.open} />)}</ul>
          {later.length > 0 && <h3>Coming up</h3>}
          <ul className="list">
            {later.map((i) => <ItemRow key={key(i)} item={i} onOpen={dialog.open} when={shortDay(i.start)} />)}
          </ul>
        </section>
        <div className="stack">
          {plans.data?.map((plan) => (
            <section className="card" key={plan.id}>
              <header className="card-head">
                <h2>{plan.name}</h2>
                <a href="#bible">{plan.percent}%</a>
              </header>
              <ReadingList plan={plan} today={today} />
            </section>
          ))}
          {plans.data?.length === 0 && (
            <section className="card">
              <h2>Bible reading</h2>
              <p className="muted">Read through the Bible in a year, or study one book at a time.</p>
              <a className="button" href="#bible">Choose a plan</a>
            </section>
          )}
          <section className="card">
            <header className="card-head">
              <h2>Today's meals</h2>
              <a href="#meals">{toBuy ? `${toBuy} to buy` : "This week"}</a>
            </header>
            {meals.data?.length === 0 && <p className="muted">Nothing planned to eat yet.</p>}
            <ul className="list">
              {slots.flatMap((s) => (meals.data ?? []).filter((m) => m.slot === s.id).map((m) => (
                <li key={m.id} className="today-meal">
                  <small>{s.name}</small>
                  <span>{m.title}{mealDetail(m) && <small>{mealDetail(m)}</small>}</span>
                </li>
              )))}
            </ul>
          </section>
          <section className="card trip-card">
            {trip ? (
              <>
                <h2>{trip.name}</h2>
                <p className="big">{trip.days_until} <span>{trip.days_until === 1 ? "day" : "days"} to go</span></p>
                <p className="muted">{dayRange(trip.start_date, trip.end_date)}</p>
                <a className="button" href="#travel">See the trip</a>
              </>
            ) : (
              <>
                <h2>Next trip</h2>
                <p className="muted">Add a trip to start the countdown.</p>
                <a className="button" href="#travel">Plan a trip</a>
              </>
            )}
          </section>
        </div>
      </div>
      <ItemDialog state={dialog} />
    </>
  );
}

const key = (i: CalendarItem) => `${i.type}${i.id}${i.type === "event" ? i.occurrence : i.start}`;
