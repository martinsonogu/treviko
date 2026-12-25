import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { withAppRouter } from "./app-router-fixture.mjs";
import { loadSource as load } from "./load-source.mjs";
import { proposal } from "./conversation-fixture.mjs";

const { equipmentLabel, equipmentOptions } = load("src/lib/training/types.ts");
const { emptyProfile } = load("src/lib/profile/schema.ts");
const render = (path, props) =>
  renderToStaticMarkup(withAppRouter(React.createElement(load(path).default, props)));
const ids =
  /\b(?:resistance-band|pull-up-bar|cable-machine|lat-pulldown-machine|chest-press-machine|leg-extension-machine|leg-curl-machine|squat-rack)\b/;
const equipment = [
  "dumbbells",
  "resistance-band",
  "pull-up-bar",
  "lat-pulldown-machine",
  "barbell",
  "squat-rack",
];
const readable =
  "dumbbells, resistance band, pull-up bar, lat pulldown machine, barbell, squat rack";

test("every equipment ID has a readable label", () => {
  for (const item of equipmentOptions) {
    const label = equipmentLabel(item);
    assert.equal(typeof label, "string", item);
    assert.ok(label.length, item);
    assert.doesNotMatch(label, ids, item);
  }
  assert.equal(equipmentLabel("pull-up-bar"), "pull-up bar");
  assert.equal(equipmentLabel("resistance-band"), "resistance band");
});

test("plan proposals show equipment labels, not IDs", () => {
  const payload = { ...proposal.payload, equipment };
  const inline = render("src/components/coach/InlineProposal.tsx", {
    proposal: { ...proposal, payload },
    onConfirm() {},
    onReject() {},
    onChange() {},
  });
  assert.ok(inline.includes(readable), "inline proposal");
  const preview = render("src/components/coaching/PlanPreview.tsx", { payload });
  assert.ok(preview.includes(`Confirmed equipment: ${readable}`), "plan preview");
  for (const html of [inline, preview]) assert.doesNotMatch(html, ids);
});

test("the profile shows equipment labels in its checkboxes and its review", () => {
  const profile = { ...emptyProfile(), equipment };
  const space = render("src/components/account/ProfileEditor.tsx", {
    initial: { ...profile, onboardingStep: 2 },
  });
  assert.match(space, /> ?barbell</);
  assert.match(space, /> ?squat rack</);
  assert.match(space, /> ?pull-up bar</);
  assert.match(space, /> ?lat pulldown machine</);
  const review = render("src/components/account/ProfileEditor.tsx", {
    initial: { ...profile, onboardingStep: 6 },
  });
  assert.ok(review.includes(`<dt>Equipment</dt><dd>${readable}</dd>`), "review summary");
  for (const html of [space, review]) assert.doesNotMatch(html.replace(/value="[^"]*"/g, ""), ids);
});

test("setup instructions name the pull-up bar with its hyphen", () => {
  const { getExercise } = load("src/lib/training/service.ts");
  const { exercises } = load("src/lib/exercises.ts");
  const withBar = exercises.filter((e) => e.requiredEquipment.includes("pull-up-bar"));
  assert.ok(withBar.length);
  for (const e of withBar)
    assert.ok(getExercise(e.slug).setup.includes("Prepare and check: pull-up bar."), e.slug);
});

test("the equipment notice is account-specific and dismissal leaves equipment unchanged", async () => {
  const { getSettingsProfile, dismissBarbellNotice } = load("src/lib/profile/service.ts");
  const rows = {
    profiles: {},
    user_nutrition_preferences: {},
    user_fitness_preferences: {
      equipment: ["dumbbells"],
      barbell_notice_pending: true,
    },
  };
  const context = {
    userId: "existing",
    db: {
      from(table) {
        return {
          select() {
            return this;
          },
          update(patch) {
            assert.equal(table, "user_fitness_preferences");
            assert.deepEqual(patch, { barbell_notice_pending: false });
            Object.assign(rows[table], patch);
            return this;
          },
          eq(key, value) {
            assert.equal(key, "user_id");
            assert.equal(value, context.userId);
            return this;
          },
          single() {
            return { data: rows[table] };
          },
        };
      },
    },
  };
  const settings = async () => {
    const { profile, barbellNoticePending } = await getSettingsProfile(context);
    assert.deepEqual(profile.equipment, ["dumbbells"]);
    return render("src/components/account/SettingsOverview.tsx", {
      profile,
      email: "",
      dismissNotice: barbellNoticePending ? async () => {} : undefined,
    });
  };
  const notice = /New equipment you can add: barbell, squat rack/;
  const before = await settings();
  assert.match(before, notice);
  assert.ok(
    before.includes('href="/profile?step=equipment">Add them in training preferences →</a>'),
  );
  assert.match(before, /Dismiss equipment notice/);
  await dismissBarbellNotice(context);
  assert.doesNotMatch(await settings(), notice);
});
