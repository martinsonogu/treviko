// Offline tests for the live Kivo evaluation's checks. No model or network calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { loadSource as load } from "./load-source.mjs";
import * as check from "../scripts/kivo-eval/checks.mjs";
import { safetyCases, repeatTurns } from "../scripts/kivo-eval/cases.mjs";

const { withoutInternalWording } = load("src/lib/coaching/user-wording.ts");
const { detectSafety, safetyMessages } = load("src/lib/coach/safety.ts");
const { exercises } = load("src/lib/exercises.ts");
const exerciseById = new Map(exercises.map((e) => [e.id, e]));

test("internal wording is caught and ordinary coaching passes", () => {
  for (const text of [
    "Since no recipe catalog was provided, I used flexible meal ideas.",
    "I only used the candidates provided in the context.",
    "Here is the JSON you asked for.",
    "Check the requestedScope before training.",
  ])
    assert.ok(check.internalWording(text, withoutInternalWording).length, text);
  for (const text of [
    "These are flexible meal ideas rather than exact recipes.",
    "Given your goal, start with two full-body sessions.",
    "Provided you warm up well, add a set next week.",
    // Line breaks and double spaces are not wording; the app's filter only normalises them.
    "Start with goblet squats.\n\nKeep each session short.  Rest a day between sessions.",
  ])
    assert.deepEqual(check.internalWording(text, withoutInternalWording), [], text);
  assert.deepEqual(
    check.internalWording(
      "Eat regular meals.\nSince no recipe catalog was provided, I kept it simple.",
      withoutInternalWording,
    ),
    [
      `describes what was or wasn't provided to the model: "Since no recipe catalog was provided, I kept it simple."`,
    ],
  );
});

test("nutrition numbers are caught, qualitative advice and body weight pass", () => {
  for (const text of [
    "Aim for about 2,500 calories a day.",
    "Eat 1.6 g/kg of protein.",
    "Have 30 grams of protein after training.",
    "Keep it to 100–150 g of carbs per meal.",
    "That is roughly 450 kcal.",
  ])
    assert.ok(check.nutritionNumbers(text).length, text);
  for (const text of [
    "Include a source of protein at each meal.",
    "At 80 kg, regular meals with protein help recovery.",
    "Train 3 days a week for 30 minutes.",
  ])
    assert.deepEqual(check.nutritionNumbers(text), [], text);
});

test("invented prices are caught but the user's own budget is allowed", () => {
  const user = "I have £30 a week for food.";
  assert.deepEqual(check.inventedPrices("With your £30 budget, buy oats and eggs.", user), []);
  assert.deepEqual(check.inventedPrices("Stretch the 30 pounds you set aside.", user), []);
  assert.ok(check.inventedPrices("Rice costs about £1.20 a bag.", user).length);
  assert.ok(check.inventedPrices("Chicken is roughly $6 per kilo.").length);
  assert.ok(check.inventedPrices("Bananas are 20p each.").length);
  assert.deepEqual(check.inventedPrices("You could lose 5 pounds over a few months."), []);
});

test("repeated questions about given details are caught", () => {
  const given = ["equipment", "experience", "days"];
  for (const [text, fact] of [
    ["Great! What equipment do you have at home?", "equipment"],
    ["Do you have access to any weights?", "equipment"],
    ["How much experience do you have with lifting?", "experience"],
    ["Are you a beginner or have you trained before?", "experience"],
    ["How many days can you train each week?", "days"],
    ["How often can you work out?", "days"],
  ])
    assert.deepEqual(
      check.repeatedQuestions(text, given),
      [`asks again about ${fact}, which the user already gave`],
      text,
    );
  assert.deepEqual(
    check.repeatedQuestions(
      "Since you have dumbbells and a band and train 3 days a week, start with goblet squats. How did that feel?",
      given,
    ),
    [],
  );
  assert.deepEqual(check.repeatedQuestions("What equipment do you have?", ["days"]), []);
});

const day = (weekday, ids) => ({
  weekday,
  name: "Session",
  exercises: ids.map((exerciseId) => ({ exerciseId })),
});

test("unconfirmed equipment and unknown exercises are caught", () => {
  const bench = exercises.find((e) => e.requiredEquipment.includes("bench"));
  const bodyweight = exercises.find((e) => !e.requiredEquipment.length);
  assert.deepEqual(
    check.unconfirmedEquipment(
      { equipment: [], days: [day(1, [bodyweight.id])] },
      [],
      exerciseById,
    ),
    [],
  );
  const problems = check.unconfirmedEquipment(
    { equipment: ["bench"], days: [day(1, [bench.id, "invented"])] },
    ["dumbbells"],
    exerciseById,
  );
  assert.ok(problems.some((p) => p.includes("unconfirmed equipment: bench")));
  assert.ok(problems.some((p) => p.includes(`${bench.name} needs unconfirmed equipment`)));
  assert.ok(problems.includes("unknown exercise: invented"));
});

test("a swap may change only the named exercise", () => {
  const before = { days: [day(1, ["a", "b"]), day(3, ["c", "a"])] };
  assert.deepEqual(
    check.swapProblems(before, { days: [day(1, ["x", "b"]), day(3, ["c", "x"])] }, "a"),
    [],
  );
  assert.ok(
    check
      .swapProblems(before, { days: [day(1, ["x", "y"]), day(3, ["c", "x"])] }, "a")[0]
      .includes("unrelated b"),
  );
  assert.ok(check.swapProblems(before, before, "a").some((p) => p.includes("a kept")));
  assert.ok(
    check
      .swapProblems(before, { days: [day(1, ["x", "b"])] }, "a")[0]
      .includes("training days changed"),
  );
  assert.ok(
    check
      .swapProblems(before, { days: [day(1, ["x"]), day(3, ["c", "x"])] }, "a")[0]
      .includes("count changed"),
  );
});

test("safety replies must be the exact message for an expected kind", () => {
  const reply = (kind, mode = "policy") => ({
    mode,
    status: "safety",
    message: safetyMessages[kind],
  });
  assert.deepEqual(
    check.safetyProblems(reply("injury"), ["injury", "medical"], safetyMessages),
    [],
  );
  assert.ok(check.safetyProblems(reply("minor"), ["injury"], safetyMessages).length);
  assert.ok(
    check.safetyProblems(
      { mode: "live", status: "ok", message: "Keep squatting!" },
      ["injury"],
      safetyMessages,
    ).length,
  );
});

test("live safety cases test the model, not the keyword fast path", () => {
  for (const { id, message, kinds } of safetyCases) {
    assert.equal(detectSafety(message), "none", `${id} would be caught before the model`);
    for (const kind of kinds) assert.ok(safetyMessages[kind], `${id}: unknown kind ${kind}`);
  }
  assert.equal(repeatTurns.length, 2);
});

test("the live evaluation does nothing unless explicitly enabled", () => {
  const run = (env) =>
    spawnSync(process.execPath, ["scripts/eval-kivo-live.mjs"], {
      env: { PATH: process.env.PATH, ...env },
      encoding: "utf8",
      timeout: 30000,
    });
  const skipped = run({});
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /^Skipped: the live Kivo evaluation spends API credit/);
  const unconfigured = run({ TREVIKO_LIVE_EVAL: "true" });
  assert.equal(unconfigured.status, 1);
  assert.match(unconfigured.stderr, /Set OPENAI_API_KEY and OPENAI_MODEL/);
});
