import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import isoCountries from "i18n-iso-countries";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { feature } from "topojson-client";
import atlas from "world-atlas/countries-50m.json";
import type { Flight, Live, TravelMap } from "./api";
import { format } from "./dates";

type Point = [number, number]; // longitude, latitude

const world = (feature(atlas, atlas.objects.countries) as GeoJSON.FeatureCollection).features
  // A country without a number in the map data (such as Kosovo) is drawn but can't be coloured.
  .map((shape) => ({ shape, code: shape.id ? isoCountries.numericToAlpha2(String(shape.id)) : undefined }));
const graticule = geoGraticule10();
const HOME: Point = [-90, 32];
const FLIGHT_MS = 7000;

const at = (p: { lat: number; lon: number }): Point => [p.lon, p.lat];

export function Globe({ map, live }: { map: TravelMap; live: Live[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [index, setIndex] = useState(0);

  const flying = live.filter((l) => l.position && l.phase === "en_route");
  const planned = map.routes.filter((r) => r.status === "planned");
  const tour = planned.length ? planned : map.routes;
  const airborne = map.routes.find((r) => r.id === flying[0]?.flight_id);
  const current: Flight | undefined = airborne ?? tour[index % (tour.length || 1)];

  // The drawing loop reads the latest values from here, so it never has to restart.
  const scene = useRef({ map, flying, current, paused, airborne: !!airborne, touring: tour.length > 1 });
  scene.current = { map, flying, current, paused, airborne: !!airborne, touring: tour.length > 1 };

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d")!;
    const projection = geoOrthographic().clipAngle(90);
    const path = geoPath(projection, context);
    let center: Point | null = null;
    let progress = 0.5;
    let shownFlight: number | undefined;
    let last = performance.now();
    let frame = 0;
    let dragging: { x: number; y: number } | null = null;
    let heldUntil = 0;
    let drawn = "";
    let drawnMap: TravelMap | null = null;

    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim();

    const line = (coordinates: Point[]) => {
      context.beginPath();
      path({ type: "LineString", coordinates });
    };

    const visible = (p: Point) => geoDistance(p, [-projection.rotate()[0], -projection.rotate()[1]]) < Math.PI / 2 - 0.02;

    const pin = (p: Point, fill: string, radius: number) => {
      const xy = visible(p) && projection(p);
      if (!xy) return;
      context.beginPath();
      context.arc(xy[0], xy[1], radius, 0, 2 * Math.PI);
      context.fillStyle = fill;
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = color("--globe-sea");
      context.stroke();
    };

    const plane = (here: Point, ahead: Point) => {
      const a = visible(here) && projection(here);
      const b = projection(ahead);
      if (!a || !b) return;
      context.save();
      context.translate(a[0], a[1]);
      context.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      context.beginPath();
      // Fuselage, wings and tail, nose pointing right.
      const outline = [[13, 0], [9, -2], [3, -2], [-3, -11], [-6, -11], [-3, -2], [-8, -2], [-11, -5], [-13, -5], [-11, 0]];
      for (const [x, y] of outline) context.lineTo(x, y);
      for (const [x, y] of [...outline].reverse()) context.lineTo(x, -y);
      context.closePath();
      context.fillStyle = "#fff";
      context.strokeStyle = color("--globe-sea");
      context.lineWidth = 1.5;
      context.stroke();
      context.fill();
      context.restore();
    };

    const draw = () => {
      const { map, flying, current } = scene.current;
      const size = element.clientWidth;
      const ratio = window.devicePixelRatio || 1;
      if (element.width !== Math.round(size * ratio)) {
        element.width = element.height = Math.round(size * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, size, size);
      projection.translate([size / 2, size / 2]).scale(size / 2 - 6).rotate([-center![0], -center![1]]);

      context.beginPath();
      path({ type: "Sphere" });
      context.fillStyle = color("--globe-sea");
      context.fill();
      context.beginPath();
      path(graticule);
      context.strokeStyle = color("--globe-grid");
      context.lineWidth = 0.5;
      context.stroke();
      for (const { shape, code } of world) {
        const status = code && map.countries[code];
        context.beginPath();
        path(shape);
        context.fillStyle = color(status ? `--${status}` : "--globe-land");
        context.fill();
        context.strokeStyle = color("--globe-sea");
        context.lineWidth = 0.5;
        context.stroke();
      }
      for (const route of map.routes) {
        line([at(route.origin), at(route.destination)]);
        context.strokeStyle = "#fff";
        context.globalAlpha = route.id === current?.id ? 1 : 0.4;
        context.lineWidth = route.id === current?.id ? 2.5 : 1.25;
        context.stroke();
        context.globalAlpha = 1;
      }
      for (const place of map.places) pin(at(place), "#fff", 4);
      for (const route of map.routes) for (const end of [route.origin, route.destination]) pin(at(end), "#fff", 3.5);

      if (flying.length) {
        for (const l of flying) {
          const route = map.routes.find((r) => r.id === l.flight_id);
          if (route) plane(at(l.position!), at(route.destination));
        }
      } else if (current) {
        const between = geoInterpolate(at(current.origin), at(current.destination));
        const p = Math.min(progress, 0.985);
        plane(between(p), between(p + 0.015));
      }
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const step = Math.min(now - last, 100);
      last = now;
      const s = scene.current;
      if (s.current?.id !== shownFlight) {
        shownFlight = s.current?.id;
        progress = s.paused ? 0.5 : 0;
        heldUntil = 0;
      }
      const target: Point = s.flying[0]?.position
        ? at(s.flying[0].position)
        : s.current ? geoInterpolate(at(s.current.origin), at(s.current.destination))(0.5) : HOME;
      if (!center) center = [target[0], target[1]];
      if (!dragging && now > heldUntil) {
        const ease = s.paused ? 1 : 1 - Math.exp(-step / 500);
        const turn = ((target[0] - center[0] + 540) % 360) - 180;
        center = [center[0] + turn * ease, center[1] + (target[1] - center[1]) * ease];
      }
      if (!s.paused && !s.airborne && s.current) {
        progress += step / FLIGHT_MS;
        if (progress > 1.15) {
          progress = 0;
          if (s.touring) setIndex((i) => i + 1);
        }
      }
      // Nothing moved: save the battery.
      const state = [center.map((c) => c.toFixed(3)), progress.toFixed(4), element.clientWidth, devicePixelRatio,
        document.documentElement.dataset.theme].join();
      if (state !== drawn || s.map !== drawnMap || s.flying.length) {
        draw();
        drawn = state;
        drawnMap = s.map;
      }
    };

    const down = (e: PointerEvent) => {
      dragging = { x: e.clientX, y: e.clientY };
      element.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging || !center) return;
      const perPixel = 115 / element.clientWidth;
      center = [
        center[0] - (e.clientX - dragging.x) * perPixel,
        Math.max(-85, Math.min(85, center[1] + (e.clientY - dragging.y) * perPixel)),
      ];
      dragging = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      dragging = null;
      // Stay where it was dragged for a while; when paused, until play is pressed.
      heldUntil = scene.current.paused ? Infinity : performance.now() + 6000;
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
    };
  }, []);

  const caption = airborne
    ? `Now flying to ${airborne.destination.city}`
    : current
      ? `${current.origin.city} to ${current.destination.city}, ${format(current.departs_local, { month: "short", day: "numeric", year: "numeric" })}`
      : "Your flights will appear here";
  return (
    <figure className="globe">
      <canvas ref={canvas} role="img" aria-label={`Globe. ${caption}. ${map.totals.countries_been} countries visited.`} />
      <figcaption>
        <span>{caption}</span>
        {current && !airborne && (
          <button className="icon-button" aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}>
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        )}
      </figcaption>
      <p className="legend"><i className="been" /> Been <i className="planned" /> Planned</p>
    </figure>
  );
}
