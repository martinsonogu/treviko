import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {withAppRouter} from './app-router-fixture.mjs';
import {loadSource as load} from './load-source.mjs';
import {proposal, userId} from './conversation-fixture.mjs';

const {getTrainingState} = load('src/lib/workouts/training-read.ts');
const {snapshotDay} = load('src/lib/workouts/service.ts');
const {emptyPerformance} = load('src/lib/workouts/schema.ts');
const {workoutBlocks} = load('src/lib/workouts/eligibility.ts');
const {emptyProfile} = load('src/lib/profile/schema.ts');
const Dashboard = load('src/components/coaching/DailyDashboard.tsx').default;
const Hub = load('src/components/workouts/WorkoutHub.tsx').default;
const plan = {id: '77777777-7777-4777-8777-777777777777', version: 1, status: 'active', payload: structuredClone(proposal.payload)};
plan.payload.days[0].name = 'Upper A';
plan.payload.days[1].exercises[0].exerciseId = 'bodyweight-squat';
const mondayInProfile = '2026-11-03T01:30:00Z';
const snapshot = snapshotDay(plan, 1);
const performance = emptyPerformance(snapshot);
performance.exercises[0].sets[0] = {done: true, amount: 8, load: 10};
const completed = {
  id: '88888888-8888-4888-8888-888888888888', plan_id: plan.id, plan_version: 1, weekday: 1,
  status: 'completed', snapshot, performance, load_unit: 'kg', version: 2,
  started_at: '2026-11-02T23:40:00Z', updated_at: '2026-11-02T23:55:00Z', finished_at: '2026-11-02T23:55:00Z',
};

function account(rows) {
  return {userId, db: {from(table) {
    assert.equal(table, 'workout_sessions');
    const filters = {};
    let count = false;
    const query = {
      select(_fields, options) { count = options?.head; return query; },
      eq(field, value) { filters[field] = value; return query; },
      order() { return query; },
      limit() { return query; },
      maybeSingle() { return query; },
      then(resolve, reject) {
        assert.equal(filters.user_id, userId);
        const matching = rows.filter(row => Object.entries(filters).every(([key, value]) => key === 'user_id' || row[key] === value));
        return Promise.resolve(count ? {count: matching.length} : {data: matching[0] ?? null}).then(resolve, reject);
      },
    };
    return query;
  }}};
}
const render = element => renderToStaticMarkup(withAppRouter(element));

async function surfaces({current = plan, rows = [], equipment = ['dumbbells'], now = mondayInProfile} = {}) {
  const clock = globalThis.Date;
  globalThis.Date = class extends clock {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return clock.parse(now); }
  };
  try {
    const context = account(rows);
    const view = {
      plan: current, timeZone: 'America/Los_Angeles', blocks: workoutBlocks(current, {...emptyProfile(), equipment}),
      meals: [], onboardingComplete: true, greeting: 'Good evening',
    };
    const training = await getTrainingState(context, view);
    return [render(React.createElement(Dashboard, {view, training})), render(await Hub({context, view}))];
  } finally {
    globalThis.Date = clock;
  }
}

test('Home and Training render the same start, recovery, review and resume decisions using the profile day', async () => {
  for (const current of [null, {...plan, status: 'paused'}]) {
    for (const html of await surfaces({current})) {
      assert.match(html, /Create my training plan/);
      assert.doesNotMatch(html, /Start workout:/);
    }
  }
  for (const html of await surfaces()) {
    assert.match(html, /Start workout: Upper Body A/);
    assert.doesNotMatch(html, /#today-workout/);
  }
  for (const html of await surfaces({now: '2026-11-03T12:00:00Z'})) {
    assert.match(html, /Recovery day/);
    assert.match(html, /No workout is scheduled today/);
  }
  for (const html of await surfaces({rows: [completed]})) {
    assert.match(html, /Completed today/);
    assert.match(html, new RegExp(`class="button" href="/training/workouts/${completed.id}/completed"`));
  }
  const active = {...completed, status: 'in_progress', finished_at: null};
  for (const html of await surfaces({rows: [active], equipment: [], now: '2026-11-03T12:00:00Z'})) {
    assert.equal((html.match(/Resume workout/g) ?? []).length, 1);
    assert.match(html, new RegExp(`href="/training/workouts/${active.id}"`));
    assert.doesNotMatch(html, /Recovery day/);
  }
});

test('meal-only revisions preserve today’s completion while revised prescriptions offer another start', async () => {
  const current = {...plan, version: 2, payload: {...plan.payload, meals: [{name: 'New meal'}]}};
  for (const html of await surfaces({current, rows: [completed]})) assert.match(html, /Completed today/);
  const revised = structuredClone(current);
  revised.payload.days[0].exercises[0].sets++;
  for (const html of await surfaces({current: revised, rows: [completed]})) {
    assert.match(html, /Last completed/);
    assert.match(html, /Repeat workout: Upper Body A/);
    assert.doesNotMatch(html, /Completed today/);
  }
});

test('equipment compatibility blocks the affected workout on both surfaces and leaves other days available', async () => {
  const [home, training] = await surfaces({equipment: []});
  for (const html of [home, training]) {
    assert.match(html, /Goblet Squat requires equipment outside your current availability/);
    assert.match(html, /Review workout with Kivo/);
    assert.doesNotMatch(html, /Start workout: Upper Body A/);
  }
  assert.match(training, /Start workout: Full-body training/);
});
