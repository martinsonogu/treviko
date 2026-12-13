import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";

const { targetedSwap } = load("src/lib/coaching/targeted-swap.ts");
const { enrichWorkout } = load("src/lib/coaching/programme.ts");
const { validatePlanPayload } = load("src/lib/coaching/validation.ts");
const { emptyProfile } = load("src/lib/profile/schema.ts");
const InlineProposal = load("src/components/coach/InlineProposal.tsx").default;
const profile = {
  ...emptyProfile(),
  experience: "beginner",
  goals: ["muscle_gain"],
  trainingDays: 3,
  sessionMinutes: 45,
  equipment: ["dumbbells", "resistance-band"],
};
const request = { goal: "muscle_gain", minutes: 45, excludedExerciseIds: [] };
const movements = ["squat", "dumbbell-floor-press", "glute-bridge", "dumbbell-curl"];
const source = {
  schemaVersion: 2,
  scope: "training_only",
  primaryGoal: "muscle_gain",
  rationale: "Three full-body workouts.",
  assumptions: [],
  experience: "beginner",
  equipment: profile.equipment,
  sessionMinutes: 45,
  progression: "Progress when technique and repetitions are consistent.",
  days: [
    [...movements, "band-pulldown"],
    [...movements, "band-triceps-pushdown"],
    [...movements, "band-pulldown"],
  ].map((exerciseIds, index) =>
    enrichWorkout(
      { weekday: index * 2 + 1, name: "Full body", exerciseIds },
      profile,
      request,
      profile.equipment,
    ),
  ),
  meals: [],
};
const ids = (day) => day.exercises.map((item) => item.exerciseId);

test("a targeted swap keeps other exercise prescriptions, workout days and order", () => {
  const result = targetedSwap("Swap Band Pulldown on Monday for something else.", source, profile);
  assert.deepEqual(result.days.slice(1), source.days.slice(1));
  assert.deepEqual(result.days[0].exercises.slice(0, 3), source.days[0].exercises.slice(0, 3));
  assert.deepEqual(
    ids(result.days[0]),
    ids(source.days[0]).map((id) => (id === "band-pulldown" ? "one-arm-dumbbell-row" : id)),
  );
  assert.deepEqual(
    result.exerciseSwaps.map((swap) => swap.detail),
    ["Band Pulldown → One-Arm Dumbbell Row on Mon"],
  );
  assert.equal(result.sessionMinutes, source.sessionMinutes);
});

test("an overhead-anchor constraint replaces every affected movement and keeps confirmed equipment", () => {
  const result = targetedSwap(
    "I have nowhere to anchor a band overhead. Can you swap the band pulldown for something else?",
    source,
    profile,
  );
  assert.deepEqual(result.equipment, ["dumbbells", "resistance-band"]);
  assert.deepEqual(result.excludedExerciseIds, ["band-pulldown", "band-triceps-pushdown"]);
  const proposed = result.days.flatMap(ids);
  for (const id of result.excludedExerciseIds) {
    assert.ok(!proposed.includes(id));
    assert.ok(
      result.days.every((day) => day.exercises.every((item) => item.substitutionId !== id)),
    );
  }
  for (const day of result.days)
    for (const movement of movements) assert.ok(ids(day).includes(movement));
  assert.deepEqual(
    result.exerciseSwaps.map((swap) => swap.detail),
    [
      "Band Pulldown → One-Arm Dumbbell Row on Mon & Fri",
      "Band Triceps Pushdown → Dumbbell Triceps Kickback on Wed",
    ],
  );
  assert.doesNotThrow(() => validatePlanPayload(result, profile, [], []));
  const html = renderToStaticMarkup(
    React.createElement(InlineProposal, {
      proposal: { payload: result, status: "pending", expires_at: "2099-01-01" },
      onConfirm() {},
      onReject() {},
      onChange() {},
    }),
  );
  assert.match(html, /Band Pulldown → One-Arm Dumbbell Row on Mon &amp; Fri/);
});

test("a swap restores the full confirmed equipment list when the old proposal used a subset", () => {
  const confirmed = { ...profile, equipment: [...profile.equipment, "bench"] };
  const result = targetedSwap(
    "Replace the Band Pulldown with Chest-Supported Row.",
    source,
    confirmed,
  );
  assert.deepEqual(result.equipment, confirmed.equipment);
  assert.ok(
    result.days.filter((day) => day.weekday !== 3).every((day) => ids(day).includes("row")),
  );
});

const noAnchor = "I have nowhere to anchor a band overhead, swap the band pulldown.";
function planWith(profile, dayExercises) {
  return {
    ...source,
    equipment: profile.equipment,
    days: dayExercises.map((exerciseIds, index) =>
      enrichWorkout(
        { weekday: index * 2 + 1, name: "Full body", exerciseIds },
        profile,
        request,
        profile.equipment,
      ),
    ),
  };
}

test("a dumbbells-only profile can replace its old band pulldown without a bench", () => {
  const dumbbells = { ...profile, equipment: ["dumbbells"] };
  const plan = planWith(dumbbells, [
    [...movements, "band-pulldown"],
    [...movements],
    [...movements, "band-pulldown"],
  ]);
  const proposal = targetedSwap(noAnchor, plan, dumbbells);
  assert.deepEqual(proposal.equipment, ["dumbbells"]);
  assert.ok(ids(proposal.days[0]).includes("one-arm-dumbbell-row"));
  assert.ok(ids(proposal.days[2]).includes("one-arm-dumbbell-row"));
});

test("an existing pull-apart stays in place and an occupied row is skipped", () => {
  const plan = planWith(profile, [
    [
      "squat",
      "glute-bridge",
      "dumbbell-floor-press",
      "one-arm-dumbbell-row",
      "band-pulldown",
      "band-pull-apart",
    ],
    [...movements, "band-triceps-pushdown"],
    [...movements, "band-pulldown"],
  ]);
  const proposal = targetedSwap(noAnchor, plan, profile);
  const monday = ids(proposal.days[0]);
  assert.ok(monday.includes("bent-over-dumbbell-row"));
  assert.ok(monday.includes("band-pull-apart"));
  assert.equal(new Set(monday).size, monday.length);
  assert.ok(ids(proposal.days[1]).includes("dumbbell-triceps-kickback"));
});

test("band-only equipment gives primary pull and triceps replacements without an overhead anchor", () => {
  const band = { ...profile, equipment: ["resistance-band"] };
  const bodyweight = ["bodyweight-squat", "push-up", "glute-bridge"];
  const plan = planWith(band, [
    [...bodyweight, "band-pulldown", "band-pull-apart"],
    [...bodyweight, "band-triceps-pushdown"],
    [...bodyweight, "band-pulldown"],
  ]);
  const proposal = targetedSwap(noAnchor, plan, band);
  assert.deepEqual(proposal.equipment, ["resistance-band"]);
  assert.ok(ids(proposal.days[0]).includes("bent-over-band-row"));
  assert.ok(ids(proposal.days[1]).includes("standing-band-triceps-extension"));
  assert.equal(new Set(ids(proposal.days[0])).size, ids(proposal.days[0]).length);
});

test("catalogue additions do not invalidate a pending proposal with older empty alternative links", () => {
  const plan = structuredClone(source);
  for (const day of plan.days)
    for (const item of day.exercises) {
      if (["band-pulldown", "band-triceps-pushdown"].includes(item.exerciseId))
        item.substitutionId = null;
    }
  assert.doesNotThrow(() => validatePlanPayload(plan, profile, [], []));
});
