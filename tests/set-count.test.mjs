import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";

const { recommend, getExercise } = load("src/lib/training/service.ts");
const { equipmentOptions, experienceLevels, muscleGroups } = load("src/lib/training/types.ts");
const setCount = load("src/components/training/SetCount.tsx");
const SetCount = setCount.default;
const ExerciseCard = load("src/components/training/ExerciseCard.tsx").default;
const ExerciseDetail = load("src/app/(experience)/training/exercises/[slug]/page.tsx").default;
const html = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));

test("only a known experience in the URL personalises the guide", () => {
  for (const level of experienceLevels) assert.equal(setCount.experienceFromQuery(level), level);
  for (const value of [undefined, "", "expert", "BEGINNER", ["beginner"], 2])
    assert.equal(setCount.experienceFromQuery(value), undefined, String(value));
});

test("the Incline Y-Raise card and its guide show the same set count", () => {
  const [card] = recommend({
    muscle: "Traps",
    experience: "beginner",
    equipment: [...equipmentOptions],
  }).filter((e) => e.slug === "incline-y-raise");
  assert.equal(card.prescription.sets, 2);
  const cardHtml = html(ExerciseCard, { exercise: card, experience: "beginner" });
  assert.match(cardHtml, /2 × 10–15 reps/);
  assert.match(cardHtml, /href="\/training\/exercises\/incline-y-raise\?experience=beginner"/);
  const guide = html(SetCount, {
    exercise: getExercise("incline-y-raise"),
    experience: "beginner",
  });
  assert.match(guide, /Beginner level: 2 × 10–15 reps/);
  assert.match(guide, /Library default: 3 × 10–15 reps\./);
});

test("every recommendation card matches its guide at every level", () => {
  let checked = 0;
  for (const experience of experienceLevels)
    for (const muscle of muscleGroups)
      for (const card of recommend({ muscle, experience, equipment: [...equipmentOptions] })) {
        const { sets, reps, unit } = card.prescription;
        const guide = html(SetCount, { exercise: getExercise(card.slug), experience });
        assert.ok(guide.includes(`level: ${sets} × ${reps} ${unit}`), `${card.slug} ${experience}`);
        checked++;
      }
  assert.ok(checked > 50, `checked ${checked} cards`);
});

test("without an experience the guide and cards keep the library default", () => {
  const exercise = getExercise("incline-y-raise");
  const guide = html(SetCount, { exercise });
  assert.match(guide, /Library suggestion: 3 × 10–15 reps/);
  assert.match(guide, /Your personalised set count appears on the Training page\./);
  const card = html(ExerciseCard, { exercise });
  assert.match(card, /href="\/training\/exercises\/incline-y-raise"/);
  assert.doesNotMatch(card, /experience=/);
});

test("the guide page shows the library default in its static shell", async () => {
  const rendered = renderToStaticMarkup(
    await ExerciseDetail({
      params: Promise.resolve({ slug: "incline-y-raise" }),
      searchParams: Promise.resolve({ experience: "beginner" }),
    }),
  );
  assert.match(rendered, /Library suggestion: 3 × 10–15 reps/);
  assert.match(rendered, /Incline Y-Raise/);
});

test("card links only carry a known experience level", () => {
  const exercise = getExercise("incline-y-raise");
  for (const experience of ["javascript:alert(1)", '"><script>x</script>', "expert", ""]) {
    const card = html(ExerciseCard, { exercise, experience });
    assert.match(card, /href="\/training\/exercises\/incline-y-raise"/, experience);
    assert.doesNotMatch(card, /experience=|javascript:|<script/i, experience);
  }
  for (const experience of experienceLevels)
    assert.match(
      html(ExerciseCard, { exercise, experience }),
      new RegExp(`href="/training/exercises/incline-y-raise\\?experience=${experience}"`),
    );
});
