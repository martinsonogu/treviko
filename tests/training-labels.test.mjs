import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";

const { getExercise } = load("src/lib/training/service.ts");
const ExerciseCard = load("src/components/training/ExerciseCard.tsx").default;
const ExerciseDetail = load("src/app/(experience)/training/exercises/[slug]/page.tsx").default;

test("alternatives and setup display equipment labels instead of identifiers", async () => {
  const html = renderToStaticMarkup(
    await ExerciseDetail({
      params: Promise.resolve({ slug: "incline-y-raise" }),
    }),
  );
  const alternatives = html.slice(html.indexOf("<h2>Alternatives</h2>"));
  assert.match(alternatives, /Band Pull-Apart<\/a>[^<]*resistance band/);
  assert.doesNotMatch(alternatives, /resistance-band/);

  const band = getExercise("band-shrug");
  assert.deepEqual(band.requiredEquipment, ["resistance-band"]);
  assert.ok(band.setup.includes("Prepare and check: resistance band."));
});

test("recommendation cards always show a focus, preferring a specific region when present", () => {
  for (const [slug, focus] of [
    ["glute-bridge", "Glutes"],
    ["band-lateral-walk", "Side glutes"],
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(ExerciseCard, {
        exercise: getExercise(slug),
      }),
    );
    assert.ok(html.includes(`class="targetRegion">Focus: ${focus}</p>`), slug);
  }
});

test("recommendation retains upstream secondary-muscle context alongside its focus", () => {
  const html = renderToStaticMarkup(
    React.createElement(ExerciseCard, {
      exercise: getExercise("glute-bridge"),
      alsoTrains: "Hamstrings",
    }),
  );
  assert.match(html, /Also trains Hamstrings/);
  assert.match(html, /Focus: Glutes/);
});

test("equipment selector keeps internal checked state while presenting readable labels", () => {
  const TrainingFilters = load("src/components/training/TrainingExplorer.tsx").TrainingFilters;
  const html = renderToStaticMarkup(
    React.createElement(TrainingFilters, {
      experience: "beginner",
      location: "home",
      equipment: ["resistance-band"],
      onExperience() {},
      onLocation() {},
      onEquipment() {},
    }),
  );
  assert.match(html, /type="checkbox" checked=""\s*\/> resistance band/);
  assert.doesNotMatch(html, /resistance-band/);
});
