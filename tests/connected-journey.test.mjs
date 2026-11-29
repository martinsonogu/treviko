import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";
import { proposal, userId } from "./conversation-fixture.mjs";

const auth = load("src/lib/auth/session.ts");
const plans = load("src/lib/coaching/service.ts");
const profiles = load("src/lib/profile/service.ts");
const workouts = load("src/lib/workouts/service.ts");
const { POST } = load("src/app/api/v1/coaching/plan/confirm/route.ts");
const { workoutActionLink } = load("src/lib/coach/workout-action.ts");
const { emptyProfile } = load("src/lib/profile/schema.ts");
const { emptyPerformance } = load("src/lib/workouts/schema.ts");

test("confirmed training resolves the next action from saved data without starting a session", async () => {
  const nativeDate = globalThis.Date;
  let clock = "2026-11-02T13:00:00Z";
  globalThis.Date = class extends nativeDate {
    constructor(...args) {
      super(...(args.length ? args : [clock]));
    }
    static now() {
      return nativeDate.parse(clock);
    }
  };
  const plan = {
    id: "77777777-7777-4777-8777-777777777777",
    status: "active",
    version: 1,
    payload: proposal.payload,
  };
  let scope = "training_only",
    active = null,
    previous = {},
    equipment = ["dumbbells"],
    unavailable = false;
  let stateReads = 0;
  const snapshot = workouts.snapshotDay(plan, 1);
  const session = {
    id: "88888888-8888-4888-8888-888888888888",
    plan_id: plan.id,
    plan_version: 1,
    weekday: 1,
    status: "in_progress",
    snapshot,
    performance: emptyPerformance(snapshot),
    load_unit: "kg",
    version: 1,
    started_at: "2026-11-02T12:00:00Z",
    updated_at: "2026-11-02T12:00:00Z",
    finished_at: null,
  };
  const edits = [
    [
      auth,
      "requireUser",
      async () => ({
        userId,
        db: {
          from() {
            assert.fail("Unexpected read or write");
          },
        },
      }),
    ],
    [
      plans,
      "getProposal",
      async () => ({ ...proposal, status: "confirmed", payload: { ...proposal.payload, scope } }),
    ],
    [
      plans,
      "publishProposal",
      async (context, id) => {
        assert.equal(context.userId, userId);
        assert.equal(id, proposal.id);
        return plan;
      },
    ],
    [profiles, "getProfile", async () => ({ ...emptyProfile(), equipment })],
    [
      workouts,
      "getActiveWorkout",
      async () => {
        stateReads++;
        if (unavailable) throw Error("unavailable");
        return active;
      },
    ],
    [workouts, "trainingCompletions", async () => previous],
    [workouts, "startWorkout", async () => assert.fail("Confirmation must not start a workout")],
  ];
  const reset = edits.map(([module, key, value]) => {
    const original = module[key];
    module[key] = value;
    return () => {
      module[key] = original;
    };
  });
  const confirm = async () => {
    const response = await POST(
      new Request("http://localhost:3000/api/v1/coaching/plan/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ proposalId: proposal.id, confirm: true }),
      }),
    );
    assert.equal(response.status, 200);
    return (await response.json()).data;
  };
  try {
    assert.deepEqual((await confirm()).workoutAction, { kind: "start" });
    active = session;
    assert.deepEqual((await confirm()).workoutAction, { kind: "resume", sessionId: session.id });
    active = null;
    previous = { 1: { ...session, status: "completed", finished_at: "2026-11-02T12:20:00Z" } };
    assert.deepEqual((await confirm()).workoutAction, { kind: "review", sessionId: session.id });
    previous = {};
    equipment = [];
    assert.deepEqual((await confirm()).workoutAction, { kind: "incompatible" });
    clock = "2026-11-03T13:00:00Z";
    const recovery = (await confirm()).workoutAction;
    assert.deepEqual(recovery, { kind: "recovery" });
    assert.equal(workoutActionLink(recovery).href, "/training?view=programme#training-programme");
    unavailable = true;
    assert.deepEqual((await confirm()).workoutAction, { kind: "programme" });
    const reads = stateReads;
    scope = "nutrition_only";
    assert.equal((await confirm()).workoutAction, undefined);
    assert.equal(stateReads, reads);
  } finally {
    reset.reverse().forEach((revert) => revert());
    globalThis.Date = nativeDate;
  }
});

test("Progress prepares a recognised evidence request only when there are recorded workouts", () => {
  const Progress = load("src/components/workouts/ProgressOverview.tsx").default;
  const { coachDraftLink, recordedProgressPrompt } = load("src/lib/coach/journey.ts");
  const { workoutHistoryRequest } = load("src/lib/coach/workout-history-intent.ts");
  const render = (count) =>
    renderToStaticMarkup(React.createElement(Progress, { count, recent: null, active: null }));
  assert.doesNotMatch(render(0), /Ask Kivo about my progress/);
  const html = render(1);
  assert.match(html, /Ask Kivo about my progress/);
  assert.ok(html.includes(coachDraftLink(recordedProgressPrompt)));
  const selection = workoutHistoryRequest(recordedProgressPrompt, []);
  assert.equal(selection.progression, true);
  assert.equal(selection.adjustPlan, false);
});
