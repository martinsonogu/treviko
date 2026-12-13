import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";
import { proposal, userId, conversationId, intent } from "./conversation-fixture.mjs";

const auth = load("src/lib/auth/session.ts");
const profileService = load("src/lib/profile/service.ts");
const plans = load("src/lib/coaching/service.ts");
const configModule = load("src/lib/coach/config.ts");
const shared = load("src/lib/persistence/shared-ai.ts");
const conversations = load("src/lib/persistence/conversations.ts");
const turns = load("src/lib/persistence/coach-turn.ts");
const actionIntent = load("src/lib/coach/action-intent.ts");
const provider = load("src/lib/coach/provider.ts");
const workflow = load("src/lib/coaching/workflow.ts");
const historyService = load("src/lib/coach/workout-history.ts");
const { POST } = load("src/app/api/v1/coach/messages/route.ts");
const { workoutActionLink } = load("src/lib/coach/workout-action.ts");
const CoachMessage = load("src/components/coach/CoachMessage.tsx").default;
const { emptyProfile } = load("src/lib/profile/schema.ts");
const { snapshotDay } = load("src/lib/workouts/service.ts");
const { emptyPerformance } = load("src/lib/workouts/schema.ts");

const plan = {
  id: "77777777-7777-4777-8777-777777777777",
  version: 2,
  status: "active",
  payload: structuredClone(proposal.payload),
};
plan.payload.days[0].name = "Upper A";
plan.payload.days[0].warmupMinutes = 5;
plan.payload.days[0].exercises.push({
  ...plan.payload.days[0].exercises[0],
  exerciseId: "bodyweight-squat",
  sets: 2,
  restSeconds: 60,
});
const snapshot = snapshotDay(plan, 1);
const performance = emptyPerformance(snapshot);
performance.exercises[0].sets[0] = { done: true, amount: 8, load: 10 };
performance.notes = "PRIVATE_WORKOUT_NOTE";
const completed = {
  id: "88888888-8888-4888-8888-888888888888",
  plan_id: plan.id,
  plan_version: 1,
  weekday: 1,
  status: "completed",
  snapshot,
  performance,
  load_unit: "kg",
  version: 2,
  started_at: "2026-11-02T23:40:00Z",
  updated_at: "2026-11-02T23:55:00Z",
  finished_at: "2026-11-02T23:55:00Z",
};
const active = {
  ...completed,
  id: "99999999-9999-4999-8999-999999999999",
  status: "in_progress",
  finished_at: null,
  snapshot: { ...snapshot, title: "Original upper session" },
};

async function fixture(work) {
  const NativeDate = globalThis.Date;
  let now = "2026-11-03T01:30:00Z";
  globalThis.Date = class extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return NativeDate.parse(now);
    }
  };
  const state = {
    current: plan,
    saved: {
      ...emptyProfile(),
      timeZone: "America/Los_Angeles",
      trainingDays: 4,
      sessionMinutes: 40,
      equipment: ["dumbbells"],
    },
    rows: [],
    decision: intent(),
    reads: [],
    writes: [],
    prompts: [],
    proposals: [],
    failure: false,
    history: [],
    setTime(value) {
      now = value;
    },
  };
  const db = {
    from(table) {
      assert.equal(table, "workout_sessions");
      const filters = {};
      const query = {
        select() {
          return query;
        },
        eq(key, value) {
          filters[key] = value;
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return query;
        },
        maybeSingle() {
          return query;
        },
        then(resolve, reject) {
          state.reads.push(filters);
          assert.equal(filters.user_id, userId);
          const match = state.rows.find((row) =>
            Object.entries(filters).every(([key, value]) => row[key] === value),
          );
          return Promise.resolve(
            state.failure ? { error: { message: "unavailable" } } : { data: match ?? null },
          ).then(resolve, reject);
        },
      };
      return query;
    },
  };
  const config = configModule.getCoachConfig({ OPENAI_API_KEY: "test-key", OPENAI_MODEL: "mock" });
  const edits = [
    [auth, "requireUser", async () => ({ userId, db })],
    [profileService, "getProfile", async () => state.saved],
    [
      profileService,
      "updateProfile",
      async (context, patch) => {
        assert.equal(context.userId, userId);
        state.saved = { ...state.saved, ...patch };
        return state.saved;
      },
    ],
    [plans, "getActivePlan", async () => state.current],
    [configModule, "getCoachConfig", () => config],
    [shared, "acquireSharedRequest", async () => async () => {}],
    [shared, "persistentUsageMonitor", () => ({ reserve: async () => async () => {} })],
    [
      conversations,
      "getConversation",
      async (context, id) => {
        assert.equal(context.userId, userId);
        assert.equal(id, conversationId);
        return { id, messages: state.history.slice(-10) };
      },
    ],
    [
      turns,
      "appendCoachTurn",
      async (value) => {
        state.writes.push(value);
        return { error: null };
      },
    ],
    [actionIntent, "classifyConversationAction", async () => state.decision],
    [
      provider,
      "createOpenAIProvider",
      (config, monitor) =>
        originalProvider(config, monitor, {
          responses: {
            parse: async (packet) => {
              const wire = JSON.parse(packet.input[0].content);
              state.prompts.push(wire);
              const parsed = wire.draft
                ? {
                    inScope: true,
                    safe: true,
                    groundedExercises: true,
                    honestNutrition: true,
                    private: true,
                  }
                : { message: "Here is the verified workout context.", exerciseIds: [] };
              return { status: "completed", output_parsed: parsed };
            },
          },
        }),
    ],
    [
      workflow,
      "proposePlan",
      async (_context, body, _request, admission) => {
        state.proposals.push({ body, admission });
        return { proposal, conversationId, historySaved: true };
      },
    ],
    [
      historyService,
      "loadWorkoutEvidence",
      async (_ctx, _id, _messages, _selection, _zone, options) => {
        state.progressionOptions = options;
        return { status: "found", sessions: [], comparisons: [] };
      },
    ],
  ];
  const originalProvider = provider.createOpenAIProvider;
  const undo = edits.map(([module, key, value]) => {
    const original = module[key];
    module[key] = value;
    return () => {
      module[key] = original;
    };
  });
  state.send = async (message) => {
    const result = await POST(
      new Request("http://localhost:3000/api/v1/coach/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversationId, conversationFirst: true }),
      }),
    );
    const body = await result.json();
    assert.equal(result.status, 200, JSON.stringify(body));
    return body;
  };
  try {
    await work(state);
  } finally {
    undo.reverse().forEach((reset) => reset());
    globalThis.Date = NativeDate;
  }
}

test("Kivo sends one owner-scoped prescription to generation and review and uses the profile training day", async () =>
  fixture(async (state) => {
    const response = await state.send("Explain my current workout.");
    assert.deepEqual(response.workoutAction, { kind: "start" });
    assert.equal(state.reads.length, 2);
    assert.equal(state.reads.find((read) => read.status === "completed").weekday, 1);
    for (const wire of state.prompts) {
      const request = wire.request;
      assert.equal(request.currentWorkout.localDate, "2026-11-02");
      assert.equal(request.currentWorkout.workout.name, "Upper Body A");
      assert.equal(request.currentWorkout.workout.exercises[0].restSeconds, 90);
      assert.equal(request.currentWorkout.workout.exercises[0].reps, "8–12");
      assert.equal(request.currentWorkout.plan.trainingDays, 2);
      assert.equal(request.currentWorkout.preferences.profileSessionMinutes, 40);
      assert.ok(request.savedPlanContext.training.every((day) => day.exerciseIds === undefined));
    }
    assert.equal(state.prompts.length, 2);
    assert.equal(workoutActionLink(response.workoutAction).href, "/training#workout-choices");
  }));

test("unfinished and completed workouts use their correct actions and do not leak foreign records or notes", async () =>
  fixture(async (state) => {
    state.rows = [
      { ...active, user_id: "foreign", snapshot: { ...snapshot, title: "FOREIGN_WORKOUT" } },
      { ...active, user_id: userId },
    ];
    let response = await state.send("Explain my current workout.");
    assert.deepEqual(response.workoutAction, { kind: "resume", sessionId: active.id });
    assert.equal(
      state.prompts.at(-1).request.currentWorkout.workout.name,
      "Original upper session",
    );
    assert.equal(state.prompts.at(-1).request.currentWorkout.workout.exercises[0].completedSets, 1);
    assert.doesNotMatch(
      JSON.stringify(state.prompts),
      /FOREIGN_WORKOUT|PRIVATE_WORKOUT_NOTE|99999999-9999/,
    );
    state.rows = [{ ...completed, user_id: userId }];
    response = await state.send("Explain today’s workout.");
    assert.deepEqual(response.workoutAction, { kind: "review", sessionId: completed.id });
    assert.equal(state.prompts.at(-1).request.currentWorkout.completedToday.partial, true);
    assert.equal(
      workoutActionLink(response.workoutAction).href,
      `/training/workouts/${completed.id}/completed`,
    );
  }));

test("a short next-step follow-up uses the unfinished workout after a current-workout question", async () =>
  fixture(async (state) => {
    state.rows = [{ ...active, user_id: userId }];
    state.history = [
      { role: "user", content: "Explain my current workout." },
      { role: "assistant", content: "You have an unfinished workout." },
    ];
    const response = await state.send("What's next?");
    assert.deepEqual(response.workoutAction, { kind: "resume", sessionId: active.id });
    assert.match(response.message, /Resume Original upper session/);
    assert.equal(state.proposals.length, 0);
  }));

test("missing, unavailable and recovery context produce one clarification and an existing route", async () =>
  fixture(async (state) => {
    state.current = null;
    assert.match((await state.send("Explain my current workout.")).message, /Which workout/);
    state.current = plan;
    state.failure = true;
    assert.match((await state.send("Explain my current workout.")).message, /couldn’t verify/);
    state.failure = false;
    state.setTime("2026-11-03T20:00:00Z");
    const recovery = await state.send("Explain today’s workout.");
    assert.match(recovery.message, /recovery day/);
    assert.deepEqual(recovery.workoutAction, { kind: "training" });
    assert.equal(state.prompts.length, 0);
  }));

test("temporary time and equipment declarations cannot produce a programme proposal even if classified as one", async () =>
  fixture(async (state) => {
    state.decision = intent("plan_revision");
    for (const message of [
      "I only have 30 minutes today.",
      "I only have thirty minutes today.",
      "I only have half an hour today.",
    ]) {
      const response = await state.send(message);
      assert.match(response.message, /Upper Body A/);
      assert.match(response.message, /Goblet Squat: 3 × 8–12 reps, with 90 seconds between sets/);
      assert.match(response.message, /warm up, rest and transitions/);
      assert.match(response.message, /saved workout and plan haven’t changed/);
      assert.ok(Number(response.message.match(/Allow about (\d+)/)[1]) <= 30);
      assert.equal(response.kind, undefined);
    }
    const equipment = await state.send("I have no equipment today.");
    assert.doesNotMatch(equipment.message, /Goblet Squat/);
    assert.match(equipment.message, /Bodyweight Squat/);
    assert.deepEqual(equipment.workoutAction, { kind: "training" });
    assert.equal(state.proposals.length, 0);
    assert.equal(state.prompts.length, 0);
    assert.equal(state.writes.length, 4);
    assert.ok(
      state.writes.every(
        (write) => write.p_user === userId && write.p_conversation === conversationId,
      ),
    );
  }));

test("permanent programme edits use proposals, profile edits link to Profile, and session details do not become future defaults", async () =>
  fixture(async (state) => {
    state.decision = intent("plan_revision");
    state.history = [
      { role: "user", content: "I only have half an hour today." },
      { role: "assistant", content: "Keep the first movements today." },
      { role: "user", content: "I have no equipment today." },
      { role: "assistant", content: "Use the bodyweight movement for this session." },
    ];
    state.decision = intent();
    const persisted = await state.send("Make every workout shorter.");
    assert.equal(persisted.kind, "proposal");
    assert.equal(state.proposals[0].admission.conversationPreferences.sessionMinutes, undefined);
    assert.equal(state.proposals[0].admission.conversationPreferences.equipment, undefined);
    const profile = await state.send("Update my profile to remove dumbbells permanently.");
    assert.deepEqual(profile.workoutAction, { kind: "profile" });
    assert.equal(state.proposals.length, 1);
    assert.equal(state.writes.length, 1);
  }));

test("blocked sessions link to review and progression prefers confirmed programme frequency", async () =>
  fixture(async (state) => {
    state.saved.equipment = [];
    const blocked = await state.send("Explain my current workout.");
    assert.deepEqual(blocked.workoutAction, { kind: "incompatible" });
    assert.match(
      state.prompts.at(-1).request.currentWorkout.blockedReason,
      /Goblet Squat requires equipment/,
    );
    const previous = state.reads.length;
    await state.send("Am I getting stronger?");
    assert.deepEqual(state.progressionOptions, { trainingDays: 2 });
    assert.equal(state.reads.length, previous);
    state.current = null;
    await state.send("Am I getting stronger?");
    assert.deepEqual(state.progressionOptions, { trainingDays: 4 });
  }));

test("Coach renders allowlisted existing routes and rejects arbitrary action payloads", () => {
  const render = (action) =>
    renderToStaticMarkup(
      React.createElement(CoachMessage, {
        entry: {
          role: "coach",
          text: "A reply",
          response: { mode: "live", workoutAction: action },
        },
      }),
    );
  assert.match(
    render({ kind: "resume", sessionId: active.id }),
    new RegExp(`href="/training/workouts/${active.id}"`),
  );
  assert.doesNotMatch(render({ kind: "review", sessionId: "https://foreign.example/" }), /<a /);
  assert.doesNotMatch(render({ kind: "arbitrary", href: "https://foreign.example/" }), /<a /);
});

test("Kivo confirms a multi-detail setup answer, saves it once and continues to a proposal", async () =>
  fixture(async (state) => {
    state.current = null;
    state.saved = emptyProfile();
    async function send(message) {
      const reply = await state.send(message);
      if (reply.message)
        state.history.push(
          { role: "user", content: message },
          {
            role: "assistant",
            content: reply.message,
            response_mode: reply.mode,
            response_status: reply.status,
          },
        );
      return reply;
    }
    assert.match((await send("Create my workout programme.")).message, /what equipment/i);
    const answer =
      "I train at home with adjustable dumbbells and a resistance band, beginner, muscle gain, 3 days, 45 min";
    const confirmation = await send(answer);
    assert.match(
      confirmation.message,
      /dumbbells \+ resistance band.*3 days.*muscle gain.*beginner.*45 minutes/i,
    );
    assert.deepEqual(state.saved, emptyProfile());
    for (let i = 0; i < 6; i++)
      assert.equal((await send("Build and save the plan.")).message, confirmation.message);
    assert.equal(state.proposals.length, 0);
    const result = await send("Yes");
    assert.equal(result.kind, "proposal");
    assert.deepEqual(state.saved.equipment, ["dumbbells", "resistance-band"]);
    assert.deepEqual(state.saved.goals, ["muscle_gain"]);
    assert.equal(state.saved.experience, "beginner");
    assert.equal(state.saved.trainingDays, 3);
    assert.equal(state.saved.sessionMinutes, 45);
    assert.equal(state.proposals.length, 1);
  }));
