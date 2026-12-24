import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { withAppRouter } from "./app-router-fixture.mjs";
import { loadSource as load } from "./load-source.mjs";
import { proposal } from "./conversation-fixture.mjs";

const Inline = load("src/components/coach/InlineProposal.tsx").default;
const meals = [
  { slot: 1, name: "Lentil and vegetable dinner", guidance: "A flexible idea.", recipeId: null },
];
const card = (payload, extra = {}) =>
  renderToStaticMarkup(
    withAppRouter(
      React.createElement(Inline, {
        proposal: { ...proposal, payload: { ...proposal.payload, ...payload } },
        onConfirm() {},
        onReject() {},
        onChange() {},
        ...extra,
      }),
    ),
  );
const equipment = ["dumbbells", "resistance-band"];

test("meal-only proposals don't show training equipment", () => {
  const html = card({ scope: "nutrition_only", days: [], meals, equipment });
  assert.match(html, /Lentil and vegetable dinner/);
  assert.doesNotMatch(html, /Equipment used|Confirmed equipment|dumbbells|resistance band/);
  assert.match(html, /Preferences and plan version are checked again when saving\./);
});

test("proposals with workouts still list their equipment", () => {
  const training = card({ equipment });
  assert.match(training, /Equipment used:\s*dumbbells, resistance band\./);
  assert.match(training, /Checked against your confirmed equipment/);
  const both = card({ scope: "training_and_nutrition", meals, equipment });
  assert.match(both, /Equipment used:\s*dumbbells, resistance band\./);
});
