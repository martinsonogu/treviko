// Treviko is for adults: profiles, the profile editor and the database all require age 18–120.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PGlite } from "@electric-sql/pglite";
import { withAppRouter } from "./app-router-fixture.mjs";
import { loadSource as load } from "./load-source.mjs";

const { userProfileSchema, profilePatchSchema, emptyProfile } = load("src/lib/profile/schema.ts");
const { profileForCoach } = load("src/lib/profile/personalisation.ts");

test("profiles accept ages 18 to 120 and reject 17", () => {
  for (const schema of [userProfileSchema, profilePatchSchema]) {
    for (const age of [18, 45, 120])
      assert.equal(schema.safeParse({ age }).success, true, `${age}`);
    for (const age of [13, 17, 121])
      assert.equal(schema.safeParse({ age }).success, false, `${age}`);
  }
  assert.equal(userProfileSchema.parse({}).age, null, "age stays optional");
});

test("the coach is not told the user's age", () => {
  const profile = userProfileSchema.parse({ age: 18, goals: ["strength"] });
  assert.equal(profileForCoach(profile).goals, "strength");
});

test("the profile editor asks for an age of 18 to 120", () => {
  const html = renderToStaticMarkup(
    withAppRouter(
      React.createElement(load("src/components/account/ProfileEditor.tsx").default, {
        initial: { ...emptyProfile(), onboardingStep: 5 },
      }),
    ),
  );
  assert.match(html, /Age \(18–120, optional\)<input type="number" min="18" max="120"/);
  assert.doesNotMatch(html, /13–120/);
});

const migration = (name) =>
  readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

test("the migration clears under-18 ages without deleting accounts, then enforces 18", async () => {
  const db = new PGlite();
  await db.exec(
    `create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`,
  );
  await db.exec(await migration("202611040001_milestone4.sql"));
  const users = {
    teen: "11111111-1111-4111-8111-111111111111",
    adult: "22222222-2222-4222-8222-222222222222",
    unset: "33333333-3333-4333-8333-333333333333",
  };
  // Signing up creates the profile row (see the milestone 4 trigger), so set its age.
  for (const [name, age] of [
    ["teen", 16],
    ["adult", 18],
    ["unset", null],
  ])
    await db.exec(
      `insert into auth.users(id) values('${users[name]}'); update public.profiles set age = ${age ?? "null"} where user_id = '${users[name]}';`,
    );

  await db.exec(await migration("202612240001_minimum_age_18.sql"));
  const rows = (await db.query("select user_id, age from public.profiles order by user_id")).rows;
  assert.deepEqual(
    rows.map((row) => row.age),
    [null, 18, null],
    "16 is cleared, 18 and unset are kept",
  );
  assert.equal(rows.length, 3, "no profile is deleted");
  await assert.rejects(
    db.exec(`update public.profiles set age = 17 where user_id = '${users.adult}'`),
    /profiles_age_check/,
  );
  await db.exec(`update public.profiles set age = 120 where user_id = '${users.adult}'`);
});
