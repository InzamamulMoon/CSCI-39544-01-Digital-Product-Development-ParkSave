import { useEffect, useRef, useState } from 'react';
import { distanceMeters } from './parkSave';

// Walking routes from OpenStreetMap's free routing server (OSRM, foot profile).
// No API key; fine for a class demo, not for a real launch (fair-use server).
// If it's slow or down, the app falls back to the straight line, and the
// walking screen keeps an "Open in Google Maps" link.
const ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const TIMEOUT_MS = 8000;
const OFF_ROUTE_M = 35; // further than this from the route: ask for a new one
const MIN_REFETCH_MS = 15000;
const RETRY_AFTER_ERROR_MS = 30000;
const NO_ROUTE_UNDER_M = 15; // right next to the car: no route needed

function lower(s) {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

// Plain-English instruction for one OSRM step.
function instructionFor(step) {
  const { type, modifier } = step.maneuver;
  const onto = step.name ? ` onto ${step.name}` : '';
  const on = step.name ? ` on ${step.name}` : '';
  if (type === 'depart') return `Head out${on}`;
  if (type === 'arrive') return 'Your car is just ahead';
  if (type === 'roundabout' || type === 'rotary') return `Go around the roundabout${onto}`;
  if (!modifier || modifier === 'straight') return `Continue${on || onto}`;
  if (modifier === 'uturn') return 'Turn around';
  return `Turn ${lower(modifier)}${onto}`;
}

// Arrow direction for the banner, in degrees (0 = pointing right).
function turnAngle(step) {
  const { type, modifier } = step.maneuver;
  if (type === 'arrive' || type === 'depart') return -90;
  switch (modifier) {
    case 'left':
    case 'sharp left':
      return 180;
    case 'slight left':
      return -135;
    case 'right':
    case 'sharp right':
      return 0;
    case 'slight right':
      return -45;
    case 'uturn':
      return 90;
    default:
      return -90; // straight on
  }
}

function nearestIndex(coords, point) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < coords.length; i += 1) {
    const d = distanceMeters(coords[i], point);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, distance: bestD };
}

export async function fetchWalkingRoute(from, to) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const url =
      `${ROUTER}/${from.longitude},${from.latitude};${to.longitude},${to.latitude}` +
      '?overview=full&geometries=geojson&steps=true';
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Route server answered ${res.status}`);
    const data = await res.json();
    const r = data.routes?.[0];
    if (data.code !== 'Ok' || !r) throw new Error(`No route (${data.code})`);
    const coords = r.geometry.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
    const steps = r.legs[0].steps.map((s) => {
      const [longitude, latitude] = s.maneuver.location;
      const at = { latitude, longitude };
      return {
        text: instructionFor(s),
        angle: turnAngle(s),
        at,
        index: nearestIndex(coords, at).index,
        arrive: s.maneuver.type === 'arrive',
      };
    });
    return {
      coords,
      steps,
      // seconds per meter from the router, so time left scales with distance left
      pace: r.distance > 0 ? r.duration / r.distance : 1 / 1.3,
    };
  } finally {
    clearTimeout(timer);
  }
}

// Where you are on the route: meters left, minutes left and the next turn.
export function progressOn(route, current, car) {
  if (!route || !current) return null;
  const { coords, steps, pace } = route;
  const { index } = nearestIndex(coords, current);
  let left = distanceMeters(current, coords[Math.min(index + 1, coords.length - 1)]);
  for (let i = index + 1; i < coords.length - 1; i += 1) {
    left += distanceMeters(coords[i], coords[i + 1]);
  }
  left += distanceMeters(coords[coords.length - 1], car); // road end -> car
  // Next turn: the first one still ahead of you (skip "Head out").
  const next = steps.find((s, i) => i > 0 && s.index > index) ?? steps[steps.length - 1];
  return {
    index, // nearest point on the route (the map trims the part you've walked)
    meters: left,
    minutes: Math.max(1, Math.round((left * pace) / 60)),
    next,
    toNext: distanceMeters(current, next.at),
  };
}

// Keeps a walking route from you to the car, refreshing it when you wander off.
// The result is tagged with the spot it belongs to, so a new spot never shows
// the old route.
export function useWalkingRoute(spot, current) {
  const [result, setResult] = useState({ key: null, route: null, failed: false });
  const state = useRef({ key: null, lastFetch: 0, busy: false, lastError: 0 });
  const spotKey = spot ? spot.savedAt : null;
  const route = result.key === spotKey ? result.route : null;

  useEffect(() => {
    const s = state.current;
    if (!spot || !current) return;
    if (s.key !== spotKey) {
      s.key = spotKey;
      s.lastFetch = 0;
      s.lastError = 0;
    }
    if (s.busy) return;
    if (distanceMeters(current, spot) < NO_ROUTE_UNDER_M) return;

    const now = Date.now();
    if (s.lastError && now - s.lastError < RETRY_AFTER_ERROR_MS) return;
    const offRoute = !route || nearestIndex(route.coords, current).distance > OFF_ROUTE_M;
    if (!offRoute || (route && now - s.lastFetch < MIN_REFETCH_MS)) return;

    s.busy = true;
    s.lastFetch = now;
    const key = spotKey;
    fetchWalkingRoute(current, spot)
      .then((r) => {
        if (state.current.key === key) setResult({ key, route: r, failed: false });
      })
      .catch((e) => {
        console.warn('Walking route unavailable, using straight line', e?.message);
        if (state.current.key !== key) return;
        state.current.lastError = Date.now();
        setResult((prev) => ({ key, route: prev.key === key ? prev.route : null, failed: true }));
      })
      .finally(() => {
        state.current.busy = false;
      });
  }, [spot, spotKey, current, route]);

  return { route, failed: result.key === spotKey && result.failed };
}
