import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSource as load } from "./load-source.mjs";
import { conversationId, userId } from "./conversation-fixture.mjs";

const { emptyProfile } = load("src/lib/profile/schema.ts");
const { programmeReviewDestination } = load("src/components/account/profile-save.ts");
const auth = load("src/lib/auth/session.ts");
const conversations = load("src/lib/persistence/conversations.ts");
const current = load("src/lib/coach/current-workout.ts");
const profiles = load("src/lib/profile/service.ts");
const plans = load("src/lib/coaching/service.ts");
const { GET } = load("src/app/api/v1/coach/conversations/[id]/route.ts");
const { savedChatEntries } = load("src/components/coach/conversation-state.ts");
const CoachMessage = load("src/components/coach/CoachMessage.tsx").default;

test("profile review draft is targeted to changed training inputs and leaves unrelated edits alone", () => {
  const original = emptyProfile();
  assert.equal(
    programmeReviewDestination(original, { ...original, displayName: "Alex", mealsPerDay: 3 }),
    null,
  );
  const destination = programmeReviewDestination(original, {
    ...original,
    equipment: ["dumbbells"],
    sessionMinutes: 45,
  });
  const url = new URL(destination, "https://treviko.test");
  assert.equal(url.pathname, "/coach");
  const draft = url.searchParams.get("prompt");
  assert.match(draft, /Revise my training programme/);
  assert.match(draft, /equipment, session duration/);
  assert.doesNotMatch(draft, /dumbbells|45|meal/);
});

test("restoring the latest workout conversation derives an owner-scoped current action and keeps saved text intact", async () => {
  const id = "88888888-8888-4888-8888-888888888888";
  const reply = {
    role: "assistant",
    content: "Your saved workout advice.",
    response_status: "ok",
    response_mode: "live",
    exercises: [],
  };
  let messages = [{ role: "user", content: "Explain my current workout." }, reply];
  let restored = 0,
    denied = false;
  const edits = [
    [auth, "requireUser", async () => ({ userId, db: {} })],
    [
      conversations,
      "getConversation",
      async (owner, conversation) => {
        assert.equal(owner.userId, userId);
        assert.equal(conversation, conversationId);
        if (denied)
          throw new (load("src/lib/api/http.ts").ApiError)(
            404,
            "NOT_FOUND",
            "Conversation not found.",
          );
        return { id: conversationId, title: "My workouts", messages };
      },
    ],
    [profiles, "getProfile", async () => emptyProfile()],
    [plans, "getActivePlan", async () => null],
    [
      current,
      "currentWorkout",
      async (owner) => {
        assert.equal(owner.userId, userId);
        restored++;
        return { action: { kind: "resume", sessionId: id } };
      },
    ],
  ];
  const reset = edits.map(([module, key, value]) => {
    const previous = module[key];
    module[key] = value;
    return () => {
      module[key] = previous;
    };
  });
  const fetchChat = () =>
    GET(new Request("http://localhost:3000"), { params: Promise.resolve({ id: conversationId }) });
  try {
    const { data } = await (await fetchChat()).json();
    assert.equal(data.messages.at(-1).content, reply.content);
    const rendered = renderToStaticMarkup(
      React.createElement(CoachMessage, { entry: savedChatEntries(data).at(-1) }),
    );
    assert.match(rendered, /Current training · Resume workout/);
    assert.match(rendered, new RegExp(`href="/training/workouts/${id}"`));
    assert.equal(reply.current_workout_action, undefined);
    for (const question of [
      "I only have thirty minutes today.",
      "I have severe chest pain during my current workout.",
      "How should I build muscle?",
    ]) {
      messages = [{ role: "user", content: question }, reply];
      const { data: historical } = await (await fetchChat()).json();
      assert.equal(historical.messages.at(-1).current_workout_action, undefined);
    }
    denied = true;
    assert.equal((await fetchChat()).status, 404);
    assert.equal(restored, 1);
  } finally {
    reset.reverse().forEach((revert) => revert());
  }
});
