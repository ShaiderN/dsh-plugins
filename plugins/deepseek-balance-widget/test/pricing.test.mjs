// Verifies the pricing-window block of the DeepSeek balance widget against a
// brute-force minute scan of the same rule, and checks the rendered strings.
// Run: node balance-pricing.test.mjs <path-to-client.js>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(process.argv[2], 'utf8');
const start = source.indexOf('// >>> deepseek pricing window');
const end = source.indexOf('// <<< deepseek pricing window');
assert.ok(start > 0 && end > start, 'pricing markers present');

const block = source.slice(start, end);
const api = new Function(`${block}; return { isPeakAt, pricingWindow, pricingRange, moscowWall, HOLIDAYS };`)();
const { isPeakAt, pricingWindow, pricingRange, moscowWall, HOLIDAYS } = api;

const MINUTE = 60 * 1000;
const nameOf = (window) => (window.peak ? 'PEAK' : 'OFF-PEAK');
const lineOf = (window, locale) => `${nameOf(window)} (${pricingRange(window, locale)})`;

// MSK wall clock -> instant.
function msk(dateKey, hour, minute = 0) {
  return Date.parse(`${dateKey}T00:00:00Z`) + (hour * 60 + minute) * MINUTE - 3 * 60 * MINUTE;
}

// Ground truth: minute-by-minute scan of the same rule, no clever edges.
function bruteIsPeak(ms) {
  const d = new Date(ms + 3 * 60 * MINUTE);
  const weekday = d.getUTCDay();
  const date = d.toISOString().slice(0, 10);
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  if (weekday === 0 || weekday === 6) return false;
  if (HOLIDAYS.has(date)) return false;
  return (minutes >= 240 && minutes < 420) || (minutes >= 540 && minutes < 780);
}

let checked = 0;
for (const [dateKey, hour] of [
  ['2026-12-05', 22], ['2026-12-06', 5], ['2026-12-07', 3], ['2026-12-07', 5],
  ['2026-12-07', 8], ['2026-12-07', 11], ['2026-12-07', 14], ['2026-12-08', 6],
  ['2026-12-11', 15], ['2026-12-11', 23], ['2026-12-12', 10], ['2026-12-14', 2],
  ['2026-10-01', 5], ['2026-10-02', 11], ['2026-10-06', 6], ['2026-10-08', 5],
  ['2026-09-30', 13], ['2026-09-30', 12], ['2026-02-15', 10], ['2026-02-24', 5],
  ['2027-02-10', 6], ['2027-02-15', 5], ['2026-12-31', 6], ['2027-01-04', 5],
]) {
  const now = msk(dateKey, hour);
  assert.equal(isPeakAt(now), bruteIsPeak(now), `isPeakAt agrees with the rule at ${dateKey} ${hour}:00 MSK`);
  const window = pricingWindow(now);
  assert.equal(window.peak, isPeakAt(now), `window.peak matches status at ${dateKey} ${hour}:00 MSK`);

  // The stretch must be one uninterrupted run of the same status ending at a
  // real change: scan until the minute after `end` and back to `start`.
  assert.ok(window.start <= now && now < window.end, `now inside [start, end) at ${dateKey} ${hour}:00 MSK`);
  for (let t = window.start; t < window.end; t += MINUTE) {
    assert.equal(bruteIsPeak(t), window.peak, `status constant inside the stretch (${new Date(t).toISOString()})`);
  }
  assert.notEqual(bruteIsPeak(window.end), window.peak, `status changes exactly at end (${new Date(window.end).toISOString()})`);
  assert.notEqual(bruteIsPeak(window.start - MINUTE), window.peak, `status differs just before start (${new Date(window.start).toISOString()})`);
  checked += 1;
}
console.log(`OK  stretch invariants for ${checked} sampled instants`);

// Rendered line: same-day windows drop the weekday, multi-day stretches keep it.
const cases = [
  ['2026-12-07', 5, 'PEAK (04:00–07:00)'],
  ['2026-12-07', 8, 'OFF-PEAK (07:00–09:00)'],
  ['2026-12-07', 10, 'PEAK (09:00–13:00)'],
  ['2026-12-07', 20, 'OFF-PEAK (13:00 Mon–04:00 Tue)'],
  ['2026-12-07', 2, 'OFF-PEAK (13:00 Fri–04:00 Mon)'],
  ['2026-12-11', 20, 'OFF-PEAK (13:00 Fri–04:00 Mon)'],
  ['2026-12-05', 22, 'OFF-PEAK (13:00 Fri–04:00 Mon)'],
  ['2026-10-02', 5, 'OFF-PEAK (13:00 Wed–04:00 Thu)'],
];
for (const [dateKey, hour, expected] of cases) {
  const now = msk(dateKey, hour);
  const wall = moscowWall(now);
  assert.equal(wall.date, dateKey, `wall date for ${dateKey} ${hour}:00 MSK`);
  assert.equal(lineOf(pricingWindow(now), 'en'), expected, `line at ${dateKey} ${hour}:00 MSK (weekday ${wall.weekday})`);
}
console.log(`OK  ${cases.length} rendered-line cases`);

// Locale-sensitive weekday text stays available.
const ru = lineOf(pricingWindow(msk('2026-12-11', 20)), 'ru');
assert.match(ru, /^OFF-PEAK \(13:00 \S+–04:00 \S+\)$/, `ru line shape: ${ru}`);
console.log(`OK  ru line: ${ru}`);

// The schedule that the user sees right now (MSK).
const now = Date.now();
const wall = moscowWall(now);
const clock = `${String(Math.floor(wall.minutes / 60)).padStart(2, '0')}:${String(wall.minutes % 60).padStart(2, '0')}`;
console.log(`live: ${wall.date} ${clock} MSK -> ${lineOf(pricingWindow(now), 'en')}`);
