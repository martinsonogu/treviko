// The proxy runs before every matched response, so a stalled Supabase call must not hold a page for long.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadSource } from "./load-source.mjs";

const { NextRequest } = createRequire(import.meta.url)("next/server");

const project = "https://abcdefghijklmnop.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_URL = project;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key_000000";
const { proxy } = loadSource("src/proxy.ts");

// An unsigned token with no key id, so getClaims asks Auth to verify it over the network.
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const expires = Math.floor(Date.now() / 1000) + 3600;
const accessToken = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "11111111-1111-4111-8111-111111111111", exp: expires, role: "authenticated" })}.${encode("signature")}`;
const session = {
  access_token: accessToken,
  refresh_token: "refresh",
  expires_at: expires,
  expires_in: 3600,
  token_type: "bearer",
  user: { id: "11111111-1111-4111-8111-111111111111" },
};
const cookie = `sb-abcdefghijklmnop-auth-token=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;

test("a stalled Supabase check gives up after about 3 seconds and still serves the page", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  // Never answers; only the proxy's own timeout can end the request.
  globalThis.fetch = (input, init) => {
    calls++;
    return new Promise((_, reject) =>
      init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }),
    );
  };
  try {
    const started = Date.now();
    const response = await proxy(
      new NextRequest(
        `${project.replace("abcdefghijklmnop.supabase.co", "treviko.test")}/training`,
        { headers: { cookie } },
      ),
    );
    const elapsed = Date.now() - started;
    assert.ok(calls > 0, "the session check reached Supabase");
    assert.ok(elapsed >= 2900 && elapsed < 5000, `gave up after ${elapsed} ms`);
    assert.equal(response.status, 200, "a failed check is tolerated");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  } finally {
    globalThis.fetch = original;
  }
});
