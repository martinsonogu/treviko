import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";

const {
  parseTrainingRequest: parse,
  applyTrainingRequest: apply,
  describeTrainingForm: describe,
  equipmentPresets,
  muscleProblem,
} = load("src/lib/training/parse-request.ts");
const { TrainingFilters, RequestError } = load("src/components/training/TrainingExplorer.tsx");
const ExerciseCard = load("src/components/training/ExerciseCard.tsx").default;
const { exercises } = load("src/lib/exercises.ts");

const gymForm = {
  muscle: "Traps",
  experience: "beginner",
  location: "gym",
  equipment: [...equipmentPresets.gym],
};
const resolve = (text, form = gymForm) => apply(parse(text), form);

test("glutes with only a resistance band at home", () => {
  const parsed = parse("I want bigger glutes but only have a resistance band at home");
  assert.deepEqual(parsed.muscles, ["Glutes"]);
  assert.equal(parsed.location, "home");
  assert.deepEqual(parsed.equipment, ["resistance-band"]);
  assert.equal(parsed.onlyListed, true);
  const form = apply(parsed, gymForm);
  assert.equal(form.location, "home");
  assert.deepEqual(form.equipment, ["resistance-band"]);
  assert.equal(describe(form), "Understood: Glutes · Home · resistance band");
});

test("no equipment means bodyweight", () => {
  const parsed = parse("chest, no equipment");
  assert.deepEqual(parsed.muscles, ["Chest"]);
  assert.equal(parsed.location, "none");
  const form = apply(parsed, gymForm);
  assert.equal(form.location, "limited");
  assert.deepEqual(form.equipment, []);
  assert.equal(describe(form), "Understood: Chest · Limited equipment · Bodyweight");
  for (const text of ["Bodyweight only, quads", "body-weight abs", "no kit, calves"])
    assert.deepEqual(resolve(text).equipment, [], text);
});

test("gym preset minus excluded equipment", () => {
  const parsed = parse("back day at the gym, no bench");
  assert.equal(parsed.location, "gym");
  assert.deepEqual(parsed.excluded, ["bench"]);
  const home = { ...gymForm, location: "home", equipment: [...equipmentPresets.home] };
  const form = apply(parsed, home);
  assert.equal(form.location, "gym");
  assert.deepEqual(
    form.equipment,
    equipmentPresets.gym.filter((item) => item !== "bench"),
  );
  assert.equal(describe({ ...form, muscle: "Lats" }), "Understood: Lats · Full gym, no bench");
});

test("'back' asks which back muscle", () => {
  const expected = "'Back' covers Lats and Upper back — which one would you like?";
  for (const text of ["back day at the gym, no bench", "Back", "I want a bigger back"]) {
    const parsed = parse(text);
    assert.deepEqual(parsed.muscles, [], text);
    assert.deepEqual(parsed.ambiguous?.muscles, ["Lats", "Upper back"], text);
    assert.deepEqual(muscleProblem(parsed), { message: expected, choices: ["Lats", "Upper back"] });
  }
  assert.deepEqual(parse("upper back, dumbbells only").muscles, ["Upper back"]);
  assert.equal(parse("upper back").ambiguous, undefined);
  assert.equal(muscleProblem(parse("upper back")), null);
  assert.match(muscleProblem(parse("something fun")).message, /^No supported muscle found/);
  assert.deepEqual(muscleProblem(parse("something fun")).choices, []);
  assert.equal(
    muscleProblem(parse("chest and biceps")).message,
    "Please target one muscle group at a time.",
  );

  const chosen = [];
  const html = renderToStaticMarkup(
    React.createElement(RequestError, {
      ...muscleProblem(parse("back day")),
      onChoose: (muscle) => chosen.push(muscle),
    }),
  );
  assert.match(html, /role="alert"/);
  assert.ok(
    html.includes("&#x27;Back&#x27; covers Lats and Upper back — which one would you like?"),
  );
  assert.deepEqual(
    [...html.matchAll(/<button type="button" class="chip">([^<]+)<\/button>/g)].map((m) => m[1]),
    ["Lats", "Upper back"],
  );
  const plain = renderToStaticMarkup(
    React.createElement(RequestError, { message: "x", choices: [], onChoose() {} }),
  );
  assert.doesNotMatch(plain, /<button/);
});

test("the summary names the gym as a whole and lists home or custom setups", () => {
  const form = { ...gymForm, muscle: "Lats" };
  assert.equal(describe(form), "Understood: Lats · Full gym");
  assert.equal(
    describe({
      ...form,
      equipment: equipmentPresets.gym.filter((i) => i !== "bench" && i !== "cable-machine"),
    }),
    "Understood: Lats · Full gym, no bench or cable machine",
  );
  assert.equal(
    describe({ ...form, location: "home", equipment: [...equipmentPresets.home] }),
    "Understood: Lats · Home · dumbbells, resistance band",
  );
  assert.equal(
    describe(resolve("beginner, dumbbells only, shoulders")),
    "Understood: Shoulders · Gym · dumbbells",
  );
  assert.equal(describe(resolve("I want to train my traps")), "Understood: Traps · Full gym");
});

test("experience and an exact equipment list", () => {
  const parsed = parse("beginner, dumbbells only, shoulders");
  assert.deepEqual(parsed.muscles, ["Shoulders"]);
  assert.equal(parsed.experience, "beginner");
  assert.deepEqual(parsed.equipment, ["dumbbells"]);
  assert.equal(parsed.onlyListed, true);
  const form = apply(parsed, { ...gymForm, experience: "advanced" });
  assert.equal(form.experience, "beginner");
  assert.equal(form.location, "gym", "location was not mentioned");
  assert.deepEqual(form.equipment, ["dumbbells"]);
});

test("abbreviations with just", () => {
  const parsed = parse("just DBs and a band for my traps");
  assert.deepEqual(parsed.muscles, ["Traps"]);
  assert.deepEqual(parsed.equipment, ["dumbbells", "resistance-band"]);
  assert.equal(parsed.onlyListed, true);
  assert.deepEqual(resolve("just DBs and a band for my traps").equipment, [
    "dumbbells",
    "resistance-band",
  ]);
});

test("equipment synonyms", () => {
  const cases = {
    barbell: "barbell",
    "Olympic bar": "barbell",
    "bar and plates": "barbell",
    "squat rack": "squat-rack",
    "power rack": "squat-rack",
    "squat stands": "squat-rack",
    Dumbbell: "dumbbells",
    "a DB": "dumbbells",
    "resistance bands": "resistance-band",
    "flat bench": "bench",
    "pull-up bar": "pull-up-bar",
    "pullup bar": "pull-up-bar",
    "chin-up bar": "pull-up-bar",
    cables: "cable-machine",
    "Cable machine": "cable-machine",
    "lat pulldown": "lat-pulldown-machine",
    "lat pull-down machine": "lat-pulldown-machine",
    "chest press": "chest-press-machine",
    "leg extension": "leg-extension-machine",
    "leg curl machine": "leg-curl-machine",
  };
  for (const [text, item] of Object.entries(cases))
    assert.deepEqual(parse(`only ${text}`).equipment, [item], text);
});

test("training and coach parsers only classify lifting racks as squat racks", () => {
  const { declaredFacts } = load("src/lib/coach/context.ts");
  const lifting = [
    "squat rack",
    "power rack",
    "squat stands",
    "rack and bar",
    "barbell and rack",
    "rack with safety arms",
    "rack with safety pins",
    "rack and a barbell",
  ];
  const other = [
    "rack",
    "dumbbell rack",
    "weight rack",
    "plate rack",
    "kettlebell rack",
    "rack of dumbbells",
    "shoe rack",
    "bike rack",
    "shoe/bike rack",
    "pull-up bar and rack",
    "chin-up bar and rack",
    "dumbbell rack and barbell",
    "barbell and rack of dumbbells",
  ];
  for (const phrase of [...lifting, ...other]) {
    const text = "I have a " + phrase;
    for (const parser of [parse, declaredFacts]) {
      assert.equal(
        parser(text).equipment?.includes("squat-rack") ?? false,
        lifting.includes(phrase),
        parser.name + " " + phrase,
      );
    }
  }
});

test("bar needs a lifting cue and stays distinct from a pull-up bar", () => {
  for (const text of ["a bar", "protein bar", "parallel bars", "bar chart"])
    assert.equal(parse(text).equipment, undefined, text);
  assert.deepEqual(parse("pull-up bar and power rack").equipment, ["pull-up-bar", "squat-rack"]);
  assert.deepEqual(parse("bar for squats and rack").equipment, ["barbell", "squat-rack"]);
  for (const text of ["bar and a power rack", "rack and a bar"])
    assert.deepEqual(parse(text).equipment, ["barbell", "squat-rack"]);
  assert.deepEqual(parse("barbell but no rack").excluded, []);
  assert.deepEqual(parse("pull-up bar, no barbell").equipment, ["pull-up-bar"]);
  assert.deepEqual(parse("no power rack or barbell").excluded, ["barbell", "squat-rack"]);
});

test("exclusions in their different phrasings", () => {
  assert.deepEqual(parse("I don't have a pull-up bar").excluded, ["pull-up-bar"]);
  assert.deepEqual(parse("I don’t have a bench").excluded, ["bench"]);
  assert.deepEqual(parse("without cables").excluded, ["cable-machine"]);
  assert.deepEqual(parse("Home workout for abs, no dumbbells").excluded, ["dumbbells"]);
  assert.deepEqual(resolve("Home workout for abs, no dumbbells").equipment, ["resistance-band"]);
  const mixed = parse("I have no bench, dumbbells only");
  assert.deepEqual(mixed.excluded, ["bench"]);
  assert.deepEqual(mixed.equipment, ["dumbbells"]);
});

test("experience phrases", () => {
  assert.equal(parse("I'm new to lifting, biceps").experience, "beginner");
  assert.equal(parse("Just starting out, calves").experience, "beginner");
  assert.equal(parse("INTERMEDIATE lifter, quads").experience, "intermediate");
  assert.equal(parse("advanced, hamstrings").experience, "advanced");
  assert.equal(parse("Just starting out, calves").onlyListed, false);
});

test("equipment names are not read as muscles", () => {
  assert.deepEqual(parse("lat pulldown for my biceps").muscles, ["Biceps"]);
  assert.deepEqual(parse("chest press machine, triceps").muscles, ["Triceps"]);
});

test("a muscle-only request keeps every other setting", () => {
  const current = {
    ...gymForm,
    experience: "intermediate",
    location: "home",
    equipment: ["bench"],
  };
  const parsed = parse("I want to train my traps");
  assert.deepEqual(parsed, { muscles: ["Traps"], onlyListed: false, excluded: [] });
  assert.deepEqual(apply(parsed, current), { ...current, muscle: "Traps" });
});

test("the filter controls render the understood request", () => {
  const form = resolve(
    "intermediate, I want bigger glutes but only have a resistance band at home",
  );
  const html = renderToStaticMarkup(
    React.createElement(TrainingFilters, {
      ...form,
      onExperience() {},
      onLocation() {},
      onEquipment() {},
    }),
  );
  assert.match(html, /<option value="intermediate" selected="">/);
  assert.match(html, /<option value="home" selected="">/);
  const checked = [...html.matchAll(/<input type="checkbox"( checked="")?\/> ([a-z -]+)</g)];
  assert.equal(checked.length, equipmentPresets.gym.length);
  assert.deepEqual(
    checked.slice(-2).map((match) => match[2]),
    ["barbell", "squat rack"],
  );
  assert.deepEqual(
    checked.filter((match) => match[1]).map((match) => match[2]),
    ["resistance band"],
  );
});

test("secondary-only results say which muscle they also train", () => {
  const exercise = exercises.find(
    (e) => !e.primaryMuscles.includes("Traps") && e.secondaryMuscles.includes("Traps"),
  );
  assert.ok(exercise, "expected an exercise with Traps as a secondary muscle");
  const html = renderToStaticMarkup(
    React.createElement(ExerciseCard, { exercise, alsoTrains: "Traps" }),
  );
  assert.match(html, /Also trains Traps/);
  assert.doesNotMatch(
    renderToStaticMarkup(React.createElement(ExerciseCard, { exercise })),
    /Also trains/,
  );
});
