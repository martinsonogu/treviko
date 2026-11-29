import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url),
  repo = process.cwd(),
  directory = await mkdtemp(path.join(tmpdir(), "treviko-typing-"));
const write = (name, text) => writeFile(path.join(directory, name), text);
let browser, socket;
try {
  await write(
    "loader.cjs",
    `const ts=require(${JSON.stringify(require.resolve("typescript"))});module.exports=function(source){return ts.transpileModule(source,{fileName:this.resourcePath,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,allowJs:true}}).outputText;};`,
  );
  await write(
    "link.jsx",
    `import React from 'react';export default function Link({children,...props}){return <a {...props}>{children}</a>;}`,
  );
  await write(
    "image.jsx",
    `import React from 'react';export default function Image({unoptimized,preload,...props}){void unoptimized;void preload;return <img {...props}/>;}`,
  );
  await write(
    "navigation.js",
    `export const useRouter=()=>({refresh(){},push(){},replace(){}});export const usePathname=()=>'/coach';`,
  );
  const { webpack } = require("next/dist/compiled/webpack/webpack");
  await new Promise((resolve, reject) =>
    webpack(
      {
        mode: "development",
        devtool: false,
        entry: path.join(repo, "tests/coach-browser-fixture.jsx"),
        output: { path: directory, filename: "client.js" },
        resolve: {
          extensions: [".tsx", ".ts", ".jsx", ".js", ".mjs", ".json"],
          modules: [path.join(repo, "node_modules"), "node_modules"],
          alias: {
            "@": path.join(repo, "src"),
            "next/link$": path.join(directory, "link.jsx"),
            "next/image$": path.join(directory, "image.jsx"),
            "next/navigation$": path.join(directory, "navigation.js"),
          },
        },
        module: {
          rules: [
            {
              test: /\.[jt]sx?$/,
              exclude: /node_modules/,
              use: path.join(directory, "loader.cjs"),
            },
          ],
        },
        infrastructureLogging: { level: "error" },
      },
      (error, stats) =>
        error || stats.hasErrors()
          ? reject(error ?? new Error(stats.toString({ all: false, errors: true })))
          : resolve(),
    ),
  );
  const css = await readFile("src/app/globals.css", "utf8");
  await write(
    "index.html",
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}</style></head><body><div id="root"></div><script src="client.js"></script></body></html>`,
  );
  browser = spawn(
    process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    [
      "--headless",
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${directory}/profile`,
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const endpoint = await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("Browser start timed out")), 20000);
    browser.once("error", reject);
    browser.stderr.on("data", (chunk) => {
      output += chunk;
      const found = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (found) {
        clearTimeout(timer);
        resolve(found[1]);
      }
    });
  });
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const value = JSON.parse(event.data),
      entry = pending.get(value.id);
    if (entry) {
      pending.delete(value.id);
      clearTimeout(entry.timer);
      if (value.error) entry.reject(new Error(value.error.message));
      else entry.resolve(value.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(method + " timed out"));
      }, 12000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const command = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const result = await command("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails)
      throw new Error(
        result.exceptionDetails.exception?.description ?? result.exceptionDetails.text,
      );
    return result.result.value;
  };
  const wait = (expression) =>
    evaluate(
      `(async()=>{for(let i=0;i<200;i++){if(${expression})return true;await new Promise(r=>setTimeout(r,15));}throw new Error('Condition timed out: '+${JSON.stringify(expression)});})()`,
    );
  const clickText = async (text) => {
    await evaluate(
      `(()=>{const button=[...document.querySelectorAll('button')].find(e=>e.textContent===${JSON.stringify(text)});button.focus();button.click();})()`,
    );
  };
  const type = async (text) => {
    await evaluate(
      `(()=>{const input=document.querySelector('#kivo-message');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,${JSON.stringify(text)});input.dispatchEvent(new Event('input',{bubbles:true}));})()`,
    );
    await wait(
      `document.querySelector('#kivo-message').value===${JSON.stringify(text)}&&!document.querySelector('.conversationForm button').disabled`,
    );
  };
  const start = async () => {
    await clickText("History");
    await wait(`document.querySelector('dialog').open`);
    await clickText("Start new conversation");
    await wait(
      `document.querySelector('.conversationWelcome')&&!document.querySelector('dialog').open`,
    );
  };
  const respond = async (kind) => {
    await evaluate(`window.__coachTest.reply(${JSON.stringify(kind)})`);
    await wait(`!document.querySelector('.typingEntry')`);
  };
  await command("Page.enable");
  await command("Page.bringToFront");
  await command("Page.navigate", { url: pathToFileURL(path.join(directory, "index.html")).href });
  await wait(`window.__coachTest&&document.querySelector('.conversationWelcome')`);
  for (const width of [375, 390, 430, 1280]) {
    await command("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: width < 850,
    });
    await start();
    await type("How should I recover?");
    await clickText("Send");
    await wait(`document.querySelector('.typingEntry')`);
    const layout = await evaluate(
      `(()=>{const indicator=document.querySelector('.typingEntry'),log=document.querySelector('.conversationMessages'),composer=document.querySelector('.conversationComposer');return {count:document.querySelectorAll('.typingEntry').length,text:indicator.textContent,last:log.lastElementChild===indicator,afterUser:indicator.previousElementSibling.classList.contains('user'),overflow:log.scrollWidth>log.clientWidth,below:indicator.getBoundingClientRect().bottom<=composer.getBoundingClientRect().top+1,delays:[...indicator.querySelectorAll('.typingDots>span')].map(e=>getComputedStyle(e).animationDelay)};})()`,
    );
    assert.equal(layout.count, 1);
    assert.equal(layout.text, "Kivo is typing");
    assert.equal(layout.last, true);
    assert.equal(layout.afterUser, true);
    assert.equal(layout.overflow, false);
    assert.equal(layout.below, true);
    assert.deepEqual(layout.delays, ["0s", "0.18s", "0.36s"]);
    if (width === 390) {
      await command("Emulation.setDeviceMetricsOverride", {
        width,
        height: 500,
        deviceScaleFactor: 1,
        mobile: true,
      });
      const keyboard = await evaluate(
        `(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {bottom:document.querySelector('.typingEntry').getBoundingClientRect().bottom,composer:document.querySelector('.conversationComposer').getBoundingClientRect().top,nav:document.querySelector('.appNav-mobile').getBoundingClientRect().top,composerBottom:document.querySelector('.conversationComposer').getBoundingClientRect().bottom};})()`,
      );
      assert.ok(keyboard.bottom <= keyboard.composer + 1, JSON.stringify(keyboard));
      assert.ok(keyboard.composerBottom <= keyboard.nav, JSON.stringify(keyboard));
      await command("Emulation.setDeviceMetricsOverride", {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
    }
    await command("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    assert.equal(
      await evaluate(`getComputedStyle(document.querySelector('.typingDots>span')).animationName`),
      "none",
    );
    await command("Emulation.setEmulatedMedia", { features: [] });
    await respond("chat");
    assert.ok(
      await evaluate(
        `document.querySelector('.conversationMessages').textContent.includes('A helpful answer')`,
      ),
    );
    await start();
    await type("Explain my current workout.");
    await clickText("Send");
    await wait(`document.querySelector('.typingEntry')`);
    await respond("workout");
    await wait(
      `document.querySelector('.chatEntry.coach a[href="/training/workouts/99999999-9999-4999-8999-999999999999"]')?.textContent.includes('Resume workout')`,
    );
    assert.ok(
      await evaluate(
        `document.querySelector('.chatEntry.coach').textContent.includes('Upper Body A')`,
      ),
    );
    console.log(
      `Passed ${width}px: one transient bubble, placement, response replacement and reduced motion`,
    );
  }
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  for (const [prompt, label] of [
    ["Create my training plan.", "Kivo is preparing your workout"],
    ["Help me plan meals to support my training.", "Kivo is preparing your meal plan"],
  ]) {
    await start();
    await clickText(prompt);
    await wait(`!document.querySelector('.conversationForm button').disabled`);
    await clickText("Send");
    await wait(`document.querySelector('.typingEntry')`);
    assert.equal(await evaluate(`document.querySelector('.typingEntry').textContent`), label);
    await respond(prompt.startsWith("Help") ? "meals" : "proposal");
    assert.ok(await evaluate(`Boolean(document.querySelector('.inlineProposal'))`));
  }
  await start();
  await clickText("Create my training plan.");
  await wait(`!document.querySelector('.conversationForm button').disabled`);
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await respond("error");
  await wait(`Boolean(document.querySelector('.composerError'))`);
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  assert.equal(await evaluate(`document.querySelectorAll('.typingEntry').length`), 1);
  await respond("timeout");
  await wait(`Boolean(document.querySelector('.composerError'))`);
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await start();
  assert.equal(await evaluate(`document.querySelectorAll('.typingEntry').length`), 0);
  await type("Another question");
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await clickText("History");
  await wait(`document.querySelector('dialog').open`);
  assert.equal(
    await evaluate(
      `[...document.querySelectorAll('button')].find(e=>e.textContent==='Test conversation').disabled`,
    ),
    true,
  );
  await clickText("Start new conversation");
  await wait(`!document.querySelector('dialog').open&&!document.querySelector('.typingEntry')`);
  await clickText("History");
  await wait(`document.querySelector('dialog').open`);
  await clickText("Test conversation");
  await wait(`!document.querySelector('dialog').open&&!document.querySelector('.typingEntry')`);
  // Discard aborted fixture requests, then restore a long history to exercise intentional scrolling.
  await evaluate(`window.__coachTest.pending.length=0;window.__coachTest.seed(40)`);
  await clickText("History");
  await wait(`document.querySelector('dialog').open`);
  await clickText("Test conversation");
  await wait(`document.querySelectorAll('.conversationMessages article').length===40`);
  await type("A question while reading history");
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await evaluate(
    `(()=>{const log=document.querySelector('.conversationMessages');log.dispatchEvent(new WheelEvent('wheel',{deltaY:-500,bubbles:true}));log.scrollTop=0;log.dispatchEvent(new Event('scroll'));})()`,
  );
  await respond("chat");
  await evaluate(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
  assert.ok(await evaluate(`document.querySelector('.conversationMessages').scrollTop<10`));
  const bodies = await evaluate(
    `window.__coachTest.requests.filter(r=>r.url==='/api/v1/coach/messages').map(r=>r.body)`,
  );
  assert.ok(bodies.length > 0);
  for (const body of bodies) {
    assert.deepEqual(Object.keys(body).sort(), [
      "conversationFirst",
      "conversationId",
      "message",
      "profile",
    ]);
    assert.doesNotMatch(JSON.stringify(body), /typingEntry|typingDots|Kivo is typing/);
  }
  console.log(
    "Passed workout/meal labels, errors, timeout, retry, cancellation, conversation switching, scroll-up preservation and unchanged request payloads. No real API/AI requests.",
  );
  // Coach polish: actual client dialogs, proposal actions and history management.
  for (const width of [375, 390, 844, 1280]) {
    await command("Emulation.setDeviceMetricsOverride", {
      width,
      height: width === 844 ? 390 : width === 1280 ? 720 : 600,
      deviceScaleFactor: 1,
      mobile: width < 850,
    });
    await clickText("Settings");
    await wait(
      `document.querySelectorAll('dialog')[1].open&&document.activeElement.getAttribute('aria-label')==='Close conversation settings and privacy'`,
    );
    const sheet = await evaluate(
      `(()=>{const dialog=document.querySelectorAll('dialog')[1],body=dialog.querySelector('.coachDialogBody'),close=dialog.querySelector('button');body.scrollTop=body.scrollHeight;const a=dialog.getBoundingClientRect(),b=close.getBoundingClientRect();return {left:a.left,right:a.right,bottom:a.bottom,closeVisible:b.top>=a.top&&b.bottom<=a.bottom,overflow:body.scrollWidth>body.clientWidth};})()`,
    );
    assert.ok(
      sheet.left >= 0 &&
        sheet.right <= width + 1 &&
        sheet.bottom <= (width === 844 ? 390 : width === 1280 ? 720 : 600) + 1,
      JSON.stringify(sheet),
    );
    assert.equal(sheet.closeVisible, true);
    assert.equal(sheet.overflow, false);
    await command("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await command("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    assert.equal(
      await evaluate(`document.querySelectorAll('dialog')[1].contains(document.activeElement)`),
      true,
    );
    await command("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await command("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await wait(`!document.querySelectorAll('dialog')[1].open`);
    assert.equal(await evaluate(`document.activeElement.textContent`), "Settings");
  }
  await command("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await clickText("Settings");
  await wait(`document.querySelectorAll('dialog')[1].open`);
  assert.deepEqual(
    await evaluate(`[...document.querySelectorAll('.temporaryGoals li')].map(e=>e.textContent)`),
    ["muscle gain", "strength"],
  );
  await evaluate(
    `(()=>{const input=document.querySelector('.temporaryGoals input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'general fitness');input.dispatchEvent(new Event('input',{bubbles:true}));})()`,
  );
  await wait(`document.querySelector('.temporaryGoals li').textContent==='general fitness'`);
  await clickText("Reset to saved preferences");
  await wait(`document.querySelectorAll('.temporaryGoals li').length===2`);
  assert.equal(
    await evaluate(
      `window.__coachTest.requests.some(r=>r.url==='/api/v1/profile'&&r.method!=='GET')`,
    ),
    false,
  );
  await evaluate(`document.querySelectorAll('dialog')[1].querySelector('button').click()`);
  await wait(`!document.querySelectorAll('dialog')[1].open`);
  await clickText("History");
  await wait(`document.querySelector('dialog').open`);
  assert.ok(
    await evaluate(
      `document.querySelector('.conversationHistory').textContent.includes('Empty conversation')`,
    ),
  );
  await evaluate(
    `(()=>{const input=document.querySelector('.historySearch input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'after a break');input.dispatchEvent(new Event('input',{bubbles:true}));})()`,
  );
  await wait(
    `document.querySelectorAll('.historyRow').length===1&&document.querySelector('.historyRow').textContent.includes('Strength after a break')`,
  );
  await clickText("Start new conversation");
  await wait(`!document.querySelector('dialog').open`);
  await start();
  await type("Create a strength programme");
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await respond("proposal");
  assert.equal(
    await evaluate(
      `window.__coachTest.requests.filter(r=>r.url==='/api/v1/coach/conversations'&&r.method==='POST').at(-1).body.title`,
    ),
    "Create a strength programme",
  );
  await clickText("Request changes");
  await wait(`document.querySelector('#kivo-message').value==='Please change this proposal: '`);
  await type("Change the first workout");
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await respond("proposal");
  assert.equal(await evaluate(`document.querySelectorAll('.inlineProposal').length`), 1);
  assert.ok(
    await evaluate(
      `[...document.querySelectorAll('button')].some(e=>e.textContent==='Review latest preview')`,
    ),
  );
  assert.equal(
    await evaluate(
      `window.__coachTest.requests.filter(r=>r.url==='/api/v1/coaching/plan/confirm').length`,
    ),
    0,
  );
  await clickText("Confirm & save");
  await wait(`document.querySelector('.inlineProposal').textContent.includes('SAVED PLAN')`);
  await wait(
    `document.querySelector('.composerNotice a')?.getAttribute('href')==='/training?view=programme#training-programme'`,
  );
  assert.match(
    await evaluate(`document.querySelector('.composerNotice').textContent`),
    /recovery day/,
  );
  assert.equal(
    await evaluate(`window.__coachTest.requests.filter(r=>r.url==='/api/v1/workouts').length`),
    0,
  );
  assert.equal(
    await evaluate(
      `window.__coachTest.requests.filter(r=>r.url==='/api/v1/coaching/plan/confirm').length`,
    ),
    1,
  );
  await type("Create another workout");
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await respond("revision");
  await clickText("Reject proposal");
  await wait(`document.querySelector('.inlineProposal').textContent.includes('REJECTED PROPOSAL')`);
  await clickText("History");
  await wait(`document.querySelector('dialog').open`);
  await evaluate(
    `(()=>{const input=document.querySelector('.historySearch input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'no matching title');input.dispatchEvent(new Event('input',{bubbles:true}));})()`,
  );
  await wait(
    `document.querySelector('.conversationHistory').textContent.includes('No conversations match')`,
  );
  await evaluate(
    `(()=>{const input=document.querySelector('.historyManage input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'My strength plan');input.dispatchEvent(new Event('input',{bubbles:true}));})()`,
  );
  await clickText("Rename");
  await wait(
    `window.__coachTest.requests.some(r=>r.method==='PATCH'&&r.body.title==='My strength plan')`,
  );
  await clickText("Delete saved conversation");
  await wait(`document.querySelector('.historyDeleteConfirm')`);
  assert.equal(
    await evaluate(`window.__coachTest.requests.filter(r=>r.method==='DELETE').length`),
    0,
  );
  await clickText("Keep conversation");
  await wait(`!document.querySelector('.historyDeleteConfirm')`);
  await clickText("Delete saved conversation");
  await clickText("Delete conversation");
  await wait(
    `document.querySelector('.conversationWelcome')&&!document.querySelector('dialog').open`,
  );
  assert.equal(
    await evaluate(`window.__coachTest.requests.filter(r=>r.method==='DELETE').length`),
    1,
  );
  console.log(
    "Passed Coach polish: 375/390/844-landscape/1280px sheets, close visibility, initial focus, Escape/focus restoration, request titles, single preview, explicit confirmation, revision/discard, searchable history, rename and confirmed deletion.",
  );
  await start();
  await clickText("Help me plan meals to support my training.");
  await wait(`!document.querySelector('.conversationForm button').disabled`);
  await clickText("Send");
  await wait(`document.querySelector('.typingEntry')`);
  await respond("meals");
  await clickText("Confirm & save");
  await wait(
    `document.querySelector('.composerNotice')?.textContent.includes('Your meal plan is saved')`,
  );
  assert.equal(await evaluate(`Boolean(document.querySelector('.composerNotice a'))`), false);

  const drafts = await evaluate("window.__coachTest.drafts");
  assert.equal(drafts.length, 2);
  for (const prompt of drafts) {
    const url = pathToFileURL(path.join(directory, "index.html"));
    url.searchParams.set("prompt", prompt);
    await command("Page.navigate", { url: url.href });
    await wait(
      `document.querySelector('#kivo-message')?.value===${JSON.stringify(prompt)}&&!document.querySelector('.conversationForm button').disabled`,
    );
    assert.equal(
      await evaluate(`window.__coachTest.requests.filter(r=>r.method==='POST').length`),
      0,
    );
  }
  console.log(
    "Passed connected journey: confirmation recovery action, meal-only receipt and onboarding/Progress drafts awaiting Send.",
  );
  await send("Browser.close");
} finally {
  socket?.close();
  browser?.kill();
  if (browser && browser.exitCode === null)
    await new Promise((resolve) => {
      browser.once("exit", resolve);
      setTimeout(resolve, 2000).unref();
    });
  await rm(directory, { recursive: true, force: true });
}
