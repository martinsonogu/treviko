import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";

const {
  startRest,
  restAfterTick,
  extendRest,
  restRemaining,
  formatRest,
  parseStoredRest,
  restTimerKey,
} = load("src/lib/workouts/rest-timer.ts");
const RestTimer = load("src/components/workouts/RestTimer.tsx").default;
const now = Date.parse("2026-11-05T10:00:00Z");

test("a rest countdown starts from the prescribed seconds", () => {
  const timer = startRest(0, 1, 90, now);
  assert.deepEqual(timer, { exerciseIndex: 0, setIndex: 1, seconds: 90, endsAt: now + 90_000 });
  assert.equal(restRemaining(timer, now), 90);
  assert.equal(restRemaining(timer, now + 400), 90, "partial seconds round up");
  assert.equal(restRemaining(timer, now + 89_001), 1);
  assert.equal(restRemaining(timer, now + 90_000), 0);
  assert.equal(restRemaining(timer, now + 200_000), 0);
  assert.equal(startRest(0, 0, 0, now), null);
  assert.equal(startRest(0, 0, Number.NaN, now), null);
  assert.equal(startRest(0, 0, 5000, now).seconds, 600, "capped at ten minutes");
});

test("ticking a set starts rest except when unticking or finishing the workout", () => {
  const sets = (...done) => ({ sets: done.map((d) => ({ done: d })) });
  const workout = [sets(false, false), sets(false)];
  assert.equal(restAfterTick(workout, 0, 0, true, 60, now).endsAt, now + 60_000);
  assert.equal(restAfterTick(workout, 0, 0, false, 60, now), null, "unticking");
  assert.equal(restAfterTick(workout, 0, 0, true, undefined, now), null, "no prescribed rest");
  assert.equal(
    restAfterTick([sets(true, true), sets(false)], 1, 0, true, 60, now),
    null,
    "final set",
  );
  assert.ok(
    restAfterTick([sets(true, false), sets(true)], 1, 0, true, 60, now),
    "a set is still open",
  );
});

test("+15s extends from now or from the current end, within the cap", () => {
  const timer = startRest(0, 0, 60, now);
  assert.equal(restRemaining(extendRest(timer, now + 10_000), now + 10_000), 65);
  const expired = extendRest(timer, now + 70_000);
  assert.equal(restRemaining(expired, now + 70_000), 15, "an expired timer restarts at 15s");
  const long = startRest(0, 0, 600, now);
  assert.equal(restRemaining(extendRest(long, now), now), 600);
});

test("countdown text uses minutes and seconds", () => {
  assert.equal(formatRest(90), "1:30");
  assert.equal(formatRest(65), "1:05");
  assert.equal(formatRest(9), "0:09");
  assert.equal(formatRest(0), "0:00");
});

test("only a running, well-formed saved timer is restored", () => {
  const timer = startRest(1, 0, 60, now);
  assert.equal(restTimerKey("abc"), "treviko:rest-timer:abc");
  assert.deepEqual(parseStoredRest(JSON.stringify(timer), now + 1000), timer);
  for (const raw of [
    null,
    "",
    "not json",
    "null",
    JSON.stringify({ ...timer, endsAt: now - 1 }),
    JSON.stringify({ ...timer, endsAt: now + 3_600_000 }),
    JSON.stringify({ ...timer, setIndex: -1 }),
    JSON.stringify({ ...timer, exerciseIndex: "0" }),
  ])
    assert.equal(parseStoredRest(raw, now), null, String(raw));
  assert.equal(parseStoredRest(JSON.stringify(timer), timer.endsAt), null, "already finished");
});

test("the timer shows the countdown, the set it follows and its controls", () => {
  const html = renderToStaticMarkup(
    React.createElement(RestTimer, {
      remaining: 75,
      after: "Squat set 2",
      onSkip() {},
      onExtend() {},
    }),
  );
  assert.match(html, /aria-label="Rest timer"/);
  assert.match(html, /role="timer" aria-label="Rest, 75 seconds left">Rest 1:15</);
  assert.match(html, /after Squat set 2/);
  assert.match(html, />\+15s<\/button>/);
  assert.match(html, />Skip rest<\/button>/);
  const over = renderToStaticMarkup(
    React.createElement(RestTimer, {
      remaining: 0,
      after: "",
      finished: true,
      onSkip() {},
      onExtend() {},
    }),
  );
  assert.match(over, /Rest over/);
  assert.doesNotMatch(over, /<button/);
});
