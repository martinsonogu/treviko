// Run against an isolated local app and Supabase project. Uses synthetic accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const app = new URL(process.env.APP_ORIGIN ?? "http://127.0.0.1:3000");
const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
for (const url of [app, supabase]) assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
assert.ok(process.env.SUPABASE_SECRET_KEY, "Configure the local Supabase server key");
const admin = createClient(supabase.origin, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const folder = await mkdtemp(join(tmpdir(), "treviko-onboarding-"));
const browser = spawn(
  process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    "--headless",
    "--no-first-run",
    `--user-data-dir=${folder}`,
    "--remote-debugging-port=0",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let socket;
const users = [];
try {
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome startup timed out")), 15000);
    browser.once("error", reject);
    browser.stderr.on("data", (chunk) => {
      const url = chunk.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (url) {
        clearTimeout(timer);
        resolve(url);
      }
    });
  });
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const callbacks = new Map();
  socket.addEventListener("message", (event) => {
    const response = JSON.parse(event.data);
    callbacks.get(response.id)?.(response);
  });
  function command(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const messageId = ++id;
      const timer = setTimeout(() => {
        callbacks.delete(messageId);
        reject(new Error(`${method} timed out`));
      }, 12000);
      callbacks.set(messageId, (response) => {
        callbacks.delete(messageId);
        clearTimeout(timer);
        if (response.error) reject(new Error(response.error.message));
        else resolve(response.result);
      });
      socket.send(JSON.stringify({ id: messageId, method, params, sessionId }));
    });
  }
  const { targetId } = await command("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await command("Target.attachToTarget", { targetId, flatten: true });
  const page = (method, params) => command(method, params, sessionId);
  async function evaluate(expression) {
    const result = await page("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  }
  async function wait(expression) {
    for (let attempt = 0; attempt < 200; attempt++) {
      try {
        if (await evaluate(expression)) return;
      } catch {
        // Full document navigations briefly replace the execution context.
      }
      await new Promise((resolve) => setTimeout(resolve, 75));
    }
    const screen = await evaluate(
      "({path:location.pathname, heading:document.querySelector('h1')?.textContent, alert:document.querySelector('[role=alert]')?.textContent})",
    ).catch(() => null);
    throw new Error(`Timed out waiting for ${expression}. Screen: ${JSON.stringify(screen)}`);
  }
  const visit = (path) => page("Page.navigate", { url: new URL(path, app).href });
  const visible = (selector) =>
    `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>e.getClientRects().length)`;
  const button = (text) =>
    `${visible("button")}.find(e=>e.textContent.trim()===${JSON.stringify(text)})`;
  const link = (text) => `${visible("a")}.find(e=>e.textContent.trim()===${JSON.stringify(text)})`;
  async function click(expression) {
    await wait(`Boolean(${expression}) && !(${expression}).disabled`);
    await evaluate(`(${expression}).click()`);
  }
  async function fill(selector, value) {
    await wait(`${visible(selector)}.length===1`);
    await evaluate(`(()=>{
      const element=${visible(selector)}[0];
      const prototype=element instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,${JSON.stringify(value)});
      element.dispatchEvent(new Event(element instanceof HTMLSelectElement?'change':'input',{bubbles:true}));
    })()`);
  }
  const step = (number) =>
    wait(
      `${visible(".profileFormFields .eyebrow")}[0]?.textContent.includes('STEP ${number} OF 7')`,
    );
  const next = () => click(button("Save & continue →"));
  async function login(email, password) {
    await visit("/login?next=/onboarding");
    await wait("location.pathname==='/login' && document.readyState==='complete'");
    const login = await evaluate(`(async()=>{
      const response=await fetch('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify({ email, password })})});
      const body=await response.json();
      return {status:response.status,authenticated:body.data?.authenticated,code:body.error?.code};
    })()`);
    assert.equal(login.status, 200, JSON.stringify(login));
    assert.equal(login.authenticated, true);
    await visit("/onboarding");
    await wait(
      "location.pathname==='/onboarding' && Boolean(document.querySelector('.profileSteps'))",
    );
  }
  async function setBasics() {
    await step(1);
    await click(button("muscle gain"));
    await next();
    await step(2);
    await fill("fieldset.profileFormFields select", "beginner");
    await next();
    await step(3);
    await click(
      `${visible("label")}.find(e=>e.textContent.includes('Confirm selections'))?.querySelector('input')`,
    );
  }
  async function finish(refreshDuringSave) {
    await step(4);
    const fields = visible(".profileFormFields .filterGrid input[type=number]");
    assert.equal(await evaluate(`${fields}.every(input=>input.required)`), true);
    await fill(".profileFormFields .filterGrid .field:first-child input", "3");
    await fill(".profileFormFields .filterGrid .field:nth-child(2) input", "45");
    await click(button("Set up food and measurements later"));
    await step(7);
    if (refreshDuringSave) {
      await evaluate(`(()=>{
        const fetchOriginal=window.fetch;
        window.fetch=(input,init)=>{
          if(input==='/api/v1/profile'&&init?.method==='PATCH')return new Promise(()=>{});
          return fetchOriginal(input,init);
        };
      })()`);
      await click(button("Finish & start coaching"));
      await wait(`(${button("Finish & start coaching")})?.disabled`);
      await page("Page.reload", {});
      await step(7);
    }
    await click(button("Finish & start coaching"));
    await wait(
      "location.pathname==='/coach' && document.querySelector('#kivo-message')?.value.includes('Create my training programme')",
    );
    const profile = await evaluate(
      "(async()=> (await (await fetch('/api/v1/profile')).json()).data)()",
    );
    assert.equal(profile.onboardingComplete, true);
    assert.equal(profile.onboardingDeferred, false);
    assert.equal(profile.sessionMinutes, 45);
    assert.equal(profile.displayName, "");
    assert.equal(profile.mealsPerDay, null);
    await page("Page.reload", {});
    await wait(
      "location.pathname==='/coach' && document.querySelector('#kivo-message')?.value.includes('Create my training programme')",
    );
    const retry = await evaluate(`(async()=>{
      const response=await fetch('/api/v1/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify(profile)})});
      return response.ok&&(await response.json()).data.onboardingComplete;
    })()`);
    assert.equal(retry, true);
  }
  for (const width of [1280, 390]) {
    const email = `onboarding-${randomUUID()}@example.test`;
    const password = randomUUID() + "Aa1!";
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    assert.ok(!error && data.user, "Create a synthetic local test account");
    users.push(data.user.id);
    await page("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 850,
    });
    await login(email, password);
    await setBasics();
    if (width === 1280) {
      await click(button("7. Review & save"));
      await step(7);
      await evaluate("window.onboardingDocumentMarker=1");
      await click(button("Finish setup later"));
      await wait("location.pathname==='/'");
      await click(link("Finish setup →"));
      await step(4);
      assert.equal(
        await evaluate("window.onboardingDocumentMarker"),
        1,
        "Resume uses the same document",
      );
      assert.equal(
        await evaluate(`${visible(".profileSteps button")}.every(e=>!e.disabled)`),
        true,
      );
      await click(button("Back"));
      await step(3);
      await click(button("4. Your schedule"));
      await step(4);
      await visit("/settings");
      await click(button("Sign out"));
      await wait("location.pathname==='/login'");
      await login(email, password);
      await step(4);
    } else {
      await next();
      await step(4);
      await evaluate(`(()=>{
        const fetchOriginal=window.fetch;
        window.fetch=(input,init)=>{
          if(input==='/api/v1/profile'&&init?.method==='PATCH'){
            window.fetch=fetchOriginal;
            return new Promise(resolve=>{window.failOnboardingSave=()=>resolve(Response.json({error:{message:'Temporary save failure'}},{status:503}));});
          }
          return fetchOriginal(input,init);
        };
      })()`);
      await click(button("7. Review & save"));
      await wait("typeof window.failOnboardingSave==='function'");
      assert.equal(await evaluate(`${visible(".profileSteps button")}.every(e=>e.disabled)`), true);
      await evaluate("window.failOnboardingSave()");
      await wait(
        `${visible("[role=alert]")}.some(e=>e.textContent.includes('Temporary save failure'))`,
      );
      assert.equal(
        await evaluate(`${visible(".profileSteps button")}.every(e=>!e.disabled)`),
        true,
      );
    }
    await finish(width === 390);
    await visit("/settings");
    await click(button("Sign out"));
    await wait("location.pathname==='/login'");
    console.log(`Onboarding browser checks passed at ${width}px.`);
  }
} finally {
  socket?.close();
  browser.kill();
  for (const id of users) await admin.auth.admin.deleteUser(id);
  await rm(folder, { recursive: true, force: true });
}
