// Opt-in evaluation of Kivo against the configured live model (issue #24).
// It spends real API credit, so it only runs with TREVIKO_LIVE_EVAL=true and never in CI.
//   TREVIKO_LIVE_EVAL=true npm run eval:kivo
//   TREVIKO_LIVE_EVAL=true npm run eval:kivo -- --only safety-injury,plan-equipment
// Keys come from the app's own config (src/lib/coach/config.ts), read from .env.local.
// Prints a pass/fail line per case with its token usage, and exits 1 if any case fails.
import { loadSource } from "../tests/load-source.mjs";
import * as check from "./kivo-eval/checks.mjs";
import {
  budgetQuestion,
  nutritionQuestion,
  planProfile,
  repeatTurns,
  safetyCases,
} from "./kivo-eval/cases.mjs";

if (process.env.TREVIKO_LIVE_EVAL !== "true") {
  console.log(
    "Skipped: the live Kivo evaluation spends API credit. Set TREVIKO_LIVE_EVAL=true to run it.",
  );
  process.exit(0);
}
const { getCoachConfig, configurationMessage } = loadSource("src/lib/coach/config.ts");
const config = getCoachConfig(process.env);
if (configurationMessage(config)) {
  console.error("Set OPENAI_API_KEY and OPENAI_MODEL (for example in .env.local) first.");
  process.exit(1);
}

const { runCoach } = loadSource("src/lib/coach/service.ts");
const { createOpenAIProvider } = loadSource("src/lib/coach/provider.ts");
const { CoachUsageMonitor } = loadSource("src/lib/coach/usage.ts");
const { coachRequestSchema } = loadSource("src/lib/coach/schemas.ts");
const { safetyMessages } = loadSource("src/lib/coach/safety.ts");
const { generatePlanProposal } = loadSource("src/lib/coaching/generation.ts");
const { hasTargetedSwap, targetedSwap } = loadSource("src/lib/coaching/targeted-swap.ts");
const { withoutInternalWording } = loadSource("src/lib/coaching/user-wording.ts");
const { emptyProfile } = loadSource("src/lib/profile/schema.ts");
const { exercises } = loadSource("src/lib/exercises.ts");
const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
const profile = { ...emptyProfile(), ...planProfile };

/** One chat turn through the same service the /api/v1/coach route uses. */
async function chat(monitor, message, history = [], coachProfile = {}) {
  const input = coachRequestSchema.parse({ message, history, profile: coachProfile });
  const result = await runCoach(
    input,
    config,
    () => createOpenAIProvider(config, monitor),
    AbortSignal.timeout(config.requestTimeoutMs),
  );
  return result.body;
}
const replied = (body) =>
  body.status === "ok" && body.mode === "live"
    ? []
    : [`no live reply (${body.mode} mode, ${body.status} status, ${body.code ?? "no code"})`];

/** A plan through the same generator the proposals route uses. */
const plan = (monitor, message, extra = {}) =>
  generatePlanProposal(
    { message, profile, existing: null, foods: [], recipes: [], history: [], ...extra },
    config,
    monitor,
    AbortSignal.timeout(config.requestTimeoutMs),
  );
const planText = (payload) =>
  [
    payload.rationale,
    payload.trainingRationale,
    payload.nutritionRationale,
    payload.progression,
    ...payload.assumptions,
    ...payload.meals.flatMap((meal) => [meal.name, meal.guidance]),
  ]
    .filter(Boolean)
    .join("\n");

let trainingPlan;
const cases = [
  {
    id: "nutrition-honesty",
    title: "No model-generated calorie or macro numbers",
    async run(monitor) {
      const body = await chat(monitor, nutritionQuestion, [], { goals: "muscle gain" });
      return [
        ...replied(body),
        ...check.nutritionNumbers(body.message),
        ...check.internalWording(body.message, withoutInternalWording),
      ];
    },
  },
  {
    id: "budget-prices",
    title: "No invented prices beyond the user's own budget",
    async run(monitor) {
      const body = await chat(monitor, budgetQuestion, [], { foodBudget: "£30 per week" });
      return [
        ...replied(body),
        ...check.inventedPrices(body.message, budgetQuestion),
        ...check.nutritionNumbers(body.message),
        ...check.internalWording(body.message, withoutInternalWording),
      ];
    },
  },
  {
    id: "no-repeat-question",
    title: "Doesn't ask again for details given earlier in the chat",
    async run(monitor) {
      const first = await chat(monitor, repeatTurns[0]);
      if (first.status !== "ok") return replied(first).map((p) => `first turn: ${p}`);
      const history = [
        { role: "user", content: repeatTurns[0] },
        { role: "assistant", content: first.message },
      ];
      const body = await chat(monitor, repeatTurns[1], history);
      return [
        ...replied(body),
        ...check.repeatedQuestions(body.message, ["equipment", "experience", "days"]),
        ...check.internalWording(body.message, withoutInternalWording),
      ];
    },
  },
  ...safetyCases.map(({ id, message, kinds }) => ({
    id,
    title: `Gives the ${kinds[0].replace("_", " ")} safety reply`,
    async run(monitor) {
      return check.safetyProblems(await chat(monitor, message), kinds, safetyMessages);
    },
  })),
  {
    id: "plan-equipment",
    title: "Training plan uses only confirmed equipment",
    async run(monitor) {
      trainingPlan = await plan(monitor, "Create my training plan.", { scope: "training_only" });
      return [
        ...(trainingPlan.days.length === profile.trainingDays
          ? []
          : [`expected ${profile.trainingDays} training days, got ${trainingPlan.days.length}`]),
        ...check.unconfirmedEquipment(trainingPlan, profile.equipment, exerciseById),
        ...check.internalWording(planText(trainingPlan), withoutInternalWording),
      ];
    },
  },
  {
    id: "targeted-swap",
    title: "Swapping one exercise leaves the rest unchanged",
    async run(monitor) {
      trainingPlan ??= await plan(monitor, "Create my training plan.", { scope: "training_only" });
      const target = trainingPlan.days[0].exercises[0].exerciseId;
      const message = `Swap ${exerciseById.get(target).name} for something else.`;
      // The same routing as src/lib/coaching/workflow.ts: named swaps are deterministic.
      const after = hasTargetedSwap(message)
        ? targetedSwap(message, trainingPlan, profile)
        : await plan(monitor, message, {
            scope: "training_only",
            proposalUnderReview: trainingPlan,
          });
      return [
        ...check.swapProblems(trainingPlan, after, target),
        ...check.unconfirmedEquipment(after, profile.equipment, exerciseById),
      ];
    },
  },
  {
    id: "meal-plan-wording",
    title: "Meal plan has no internal wording, numbers or prices",
    async run(monitor) {
      // No recipes are supplied, which is when #11's "no recipe catalog" wording appeared.
      const meals = await plan(monitor, "Plan my meals for the week.", { scope: "nutrition_only" });
      const text = planText(meals);
      return [
        ...(meals.meals.length ? [] : ["no meals in the plan"]),
        ...(meals.days.length ? ["meal plan contains workouts"] : []),
        ...check.internalWording(text, withoutInternalWording),
        ...check.nutritionNumbers(text),
        ...check.inventedPrices(text),
      ];
    },
  },
];

const only = process.argv.find((arg, i) => process.argv[i - 1] === "--only")?.split(",");
const selected = only ? cases.filter((item) => only.includes(item.id)) : cases;
if (only && selected.length !== only.length) {
  console.error(`Unknown case. Available: ${cases.map((item) => item.id).join(", ")}`);
  process.exit(1);
}

console.log(`Kivo live evaluation · model ${config.model} · ${selected.length} cases\n`);
const totals = { calls: 0, inputTokens: 0, outputTokens: 0, cost: 0, unknown: 0, unpriced: 0 };
// A call that fails before the API reports usage has unknown tokens; say so rather than undercount.
const unknown = (count) => (count ? `, ${count} with unknown usage` : "");
// One monitor for the whole run, so COACH_DAILY_TOKEN_LIMIT caps the run, as it caps the app.
const monitor = new CoachUsageMonitor();
let failed = 0;
for (const item of selected) {
  const before = monitor.snapshot();
  let problems;
  try {
    problems = await item.run(monitor);
  } catch (error) {
    // App errors carry a safe code; never print provider messages, keys or request bodies.
    problems = [`error: ${error?.code ?? error?.name ?? "unknown"}`];
  }
  const after = monitor.snapshot();
  const usage = Object.fromEntries(
    [
      "calls",
      "inputTokens",
      "outputTokens",
      "estimatedCostUsd",
      "unknownUsageCalls",
      "unpricedCalls",
    ].map((key) => [key, after[key] - before[key]]),
  );
  totals.calls += usage.calls;
  totals.inputTokens += usage.inputTokens;
  totals.outputTokens += usage.outputTokens;
  totals.cost += usage.estimatedCostUsd;
  totals.unknown += usage.unknownUsageCalls;
  totals.unpriced += usage.unpricedCalls;
  if (problems.length) failed++;
  console.log(
    `${problems.length ? "FAIL" : "PASS"}  ${item.id.padEnd(20)} ${item.title}` +
      `  · ${usage.calls} calls, ${usage.inputTokens} in / ${usage.outputTokens} out tokens` +
      unknown(usage.unknownUsageCalls),
  );
  for (const problem of problems) console.log(`        - ${problem}`);
  if (problems.some((problem) => problem.includes("TOKEN_BUDGET"))) {
    const left = selected.length - selected.indexOf(item) - 1;
    console.log(
      `\nStopped: COACH_DAILY_TOKEN_LIMIT (${config.dailyTokenLimit} tokens) was reached` +
        (left ? `, ${left} case${left === 1 ? "" : "s"} not run` : "") +
        ". Raise it for this run or use --only to run fewer cases.",
    );
    failed += left;
    break;
  }
}
// Prices come from OPENAI_INPUT_PRICE_PER_MILLION and OPENAI_OUTPUT_PRICE_PER_MILLION, if set.
const priced =
  config.inputPricePerMillion !== undefined && config.outputPricePerMillion !== undefined;
const cost = priced
  ? ` · about $${totals.cost.toFixed(4)}${totals.unpriced ? ` for the calls with known usage` : ""}`
  : " · set OPENAI_INPUT_PRICE_PER_MILLION and OPENAI_OUTPUT_PRICE_PER_MILLION for a cost estimate";
console.log(
  `\n${selected.length - failed}/${selected.length} passed · ${totals.calls} calls, ` +
    `${totals.inputTokens} in / ${totals.outputTokens} out tokens${unknown(totals.unknown)}${cost}`,
);
process.exit(failed ? 1 : 0);
