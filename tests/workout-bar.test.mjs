import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { withAppRouter } from "./app-router-fixture.mjs";
import { loadSource as load } from "./load-source.mjs";
import { proposal } from "./conversation-fixture.mjs";

const schema = load("src/lib/workouts/schema.ts"),
  service = load("src/lib/workouts/service.ts");
const Editor = load("src/components/workouts/WorkoutEditor.tsx").default;
const plan = {
  id: "77777777-7777-4777-8777-777777777777",
  version: 3,
  status: "active",
  payload: proposal.payload,
};
const snapshot = service.snapshotDay(plan, 1);
const session = (performance) => ({
  id: "88888888-8888-4888-8888-888888888888",
  plan_id: plan.id,
  plan_version: 3,
  weekday: 1,
  status: "in_progress",
  snapshot,
  performance,
  load_unit: "kg",
  version: 1,
  started_at: "2026-11-05T10:00:00Z",
  updated_at: "2026-11-05T10:00:00Z",
  finished_at: null,
});
const status = (performance) => {
  const html = renderToStaticMarkup(
    withAppRouter(React.createElement(Editor, { initial: session(performance), previous: [] })),
  );
  return html.match(/<p role="status" aria-live="polite"[^>]*>([^<]*)<\/p>/)?.[1];
};
const fresh = () => schema.emptyPerformance(snapshot);

test("saved progress means a logged value, a ticked set or a note", () => {
  assert.equal(schema.hasRecordedProgress(fresh()), false);
  const cases = [
    (p) => (p.exercises[0].sets[0].load = 20),
    (p) => (p.exercises[0].sets[1].amount = 8),
    (p) => Object.assign(p.exercises[0].sets[0], { amount: 8, done: true }),
    (p) => (p.exercises[0].notes = "Felt easy"),
    (p) => (p.notes = "Short on time"),
  ];
  for (const change of cases) {
    const performance = fresh();
    change(performance);
    assert.equal(schema.hasRecordedProgress(performance), true, String(change));
  }
  const blank = fresh();
  blank.notes = "   ";
  assert.equal(schema.hasRecordedProgress(blank), false, "whitespace is not progress");
});

test("a brand-new workout says it has started, not that it is ready to resume", () => {
  assert.equal(status(fresh()), "Workout started · log your first set when you’re ready.");
  const resumed = fresh();
  resumed.exercises[0].sets[0] = { load: 10, amount: 8, done: true };
  assert.equal(status(resumed), "Ready to resume · showing saved progress.");
});

test("the save bar stays sticky with the rest timer and reserves its measured height", () => {
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  // Confirm dialogs and errors make the bar static; the rest timer must not.
  assert.match(
    css,
    /\.workoutSaveBar:has\(section:not\(\.restTimer\)\),\.workoutSaveBar:has\(\[role=alert\]\)\{position:static\}/,
  );
  assert.doesNotMatch(css, /\.workoutSaveBar:has\(section\)[,{]/);
  assert.match(
    css,
    /html\.workoutBarStuck\{scroll-padding-block-end:var\(--workout-bar-clearance\)\}/,
  );
  const source = fs.readFileSync("src/components/workouts/WorkoutEditor.tsx", "utf8");
  assert.match(source, /ref=\{measureSaveBar\}/);
  assert.match(source, /new ResizeObserver\(update\)/);
});

test("the bar is one compact row and workout options sit at the top of the workout", () => {
  const html = renderToStaticMarkup(
    withAppRouter(React.createElement(Editor, { initial: session(fresh()), previous: [] })),
  );
  const bar = html.slice(html.indexOf('class="workoutSaveBar"'));
  const row = bar.slice(0, bar.indexOf('<p class="visuallyHidden"'));
  assert.match(row, /class="workoutBarRow"/);
  assert.match(row, /role="status" aria-live="polite" class="workoutBarStatus"/);
  assert.match(row, />Save progress<\/button>/);
  assert.match(row, />Finish workout<\/button>/);
  assert.doesNotMatch(bar, /workoutRecovery|Workout options/, "options are not in the bar");
  const header = html.slice(0, html.indexOf("</header>"));
  assert.match(
    header,
    /<details class="workoutRecovery"><summary>Workout options · discard &amp; history<\/summary>/,
  );
  assert.match(header, /Discard workout/);
  assert.match(header, /Training history/);
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  assert.match(
    css,
    /\.workoutSaveBar \.button,\.workoutSaveBar \.chip\{min-height:44px;min-width:44px\}/,
  );
  // Phones keep a sticky bar now that it is compact.
  assert.doesNotMatch(css, /max-width:450px\)\{[^@]*\.workoutSaveBar\{position:static\}/);
});

test("editing shows a short unsaved status", () => {
  const source = fs.readFileSync("src/components/workouts/WorkoutEditor.tsx", "utf8");
  assert.match(source, /setNotice\("Unsaved edits"\)/);
  assert.doesNotMatch(source, /Save progress before leaving/);
});
