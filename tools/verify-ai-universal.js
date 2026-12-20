/* Playwright Electron E2E verification for VOID Universal AI Provider System.
 * Tests all 5 AI Settings tabs, 28-provider searchable catalog modal, Custom Local Provider
 * connected to a real local mock HTTP server, real DPAPI safeStorage encryption, SSE streaming
 * in the AI Drawer, Local Only badge, zero plaintext leaks, and restart persistence. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "visual-comparisons", "ai-universal");
fs.mkdirSync(OUT, { recursive: true });

function startMockServer() {
  return new Promise((resolve) => {
    const srv = http.createServer(async (req, res) => {
      let body = "";
      for await (const ch of req) body += ch;
      if (req.url === "/v1/models") {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({
          data: [
            { id: "void-local-llm", name: "VOID Local LLM", context_length: 32768, supported_parameters: ["tools"] },
            { id: "minimal-model" },
          ],
        }));
        return;
      }
      if (req.url === "/v1/chat/completions") {
        const j = JSON.parse(body || "{}");
        if (j.stream) {
          res.setHeader("Content-Type", "text/event-stream");
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "Потоковый " } }] })}\n\n`);
          await new Promise((r) => setTimeout(r, 80));
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "ответ от локальной модели!" } }], usage: { prompt_tokens: 10, completion_tokens: 6 } })}\n\n`);
          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ choices: [{ message: { content: "OK" } }], usage: { prompt_tokens: 4, completion_tokens: 1 } }));
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    });
    srv.listen(0, "127.0.0.1", () => resolve({ server: srv, base: `http://127.0.0.1:${srv.address().port}` }));
  });
}

async function launchApp(tmpDir) {
  const launchOpts = process.env.VOID_EXE
    ? { executablePath: process.env.VOID_EXE, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmpDir } }
    : { args: ["."], cwd: ROOT, env: { ...process.env, PORTABLE_EXECUTABLE_DIR: tmpDir } };
  const app = await electron.launch(launchOpts);
  let ui;
  for (let i = 0; i < 200; i++) {
    ui = app.windows().find((w) => w.url().includes("ui.html"));
    if (ui) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ui) throw new Error("ui.html window not found");
  await ui.waitForTimeout(400);
  await ui.evaluate(() => window.void.command("welcome"));
  await ui.waitForTimeout(250);
  return { app, ui };
}

(async () => {
  const mock = await startMockServer();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "void-ai-ui-"));
  const pageErrors = [];
  const consoleErrors = [];
  let app = null;
  let exitCode = 0;

  try {
    console.log("=== VOID Universal AI UI Verification ===");
    const first = await launchApp(tmp);
    app = first.app;
    const ui = first.ui;
    ui.on("pageerror", (e) => pageErrors.push(e.message));
    ui.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

    await ui.setViewportSize({ width: 1360, height: 860 });
    await ui.evaluate(() => window.void.command("panel", "ai"));
    await ui.waitForTimeout(450);

    // 1. Verify all 5 tabs render
    const tabCount = await ui.locator(".aiTabBtn").count();
    assert.equal(tabCount, 5, `expected 5 tabs, got ${tabCount}`);
    const overflow1 = await ui.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(overflow1, false, "horizontal overflow on providers tab");
    await ui.screenshot({ path: path.join(OUT, "ai-providers.png") });
    console.log("  PASS  Providers tab rendered (5 tabs, zero overflow)");

    // 2. Open Add Provider modal & verify 28 built-in catalog items + search
    await ui.locator('[data-act="aiOpenAddProv"]').click();
    await ui.waitForSelector("dialog.aiDlg");
    const catCount = await ui.locator(".aiCatItem").count();
    assert.equal(catCount, 28, `expected 28 catalog items, got ${catCount}`);
    await ui.screenshot({ path: path.join(OUT, "ai-add-provider-modal.png") });

    await ui.fill("#aiCatSearch", "ollama");
    await ui.waitForTimeout(100);
    const visCount = await ui.locator(".aiCatItem:not([hidden])").count();
    assert.equal(visCount, 1, `expected 1 matching item for 'ollama', got ${visCount}`);

    // Fill Custom Local Provider pointing at our mock HTTP server + secret sentinel
    const sentinel = "sk-UI-DPAPI-TEST-SECRET-7777";
    await ui.click("#aiCatCustom");
    await ui.fill('#aiProvForm [name="name"]', "Local Mock LLM");
    await ui.selectOption('#aiProvForm [name="type"]', "local");
    await ui.selectOption('#aiProvForm [name="apiFormat"]', "openai");
    await ui.selectOption('#aiProvForm [name="authType"]', "bearer");
    await ui.fill('#aiProvForm [name="baseUrl"]', `${mock.base}/v1`);
    await ui.fill('#aiProvForm [name="defaultModel"]', "void-local-llm");
    await ui.fill('#aiProvForm [name="apiKey"]', sentinel);
    await ui.click('#aiProvForm button[type="submit"]');
    await ui.waitForTimeout(350);
    console.log("  PASS  Add Provider modal (28 templates, search, custom local provider saved)");

    // Find new provider ID
    const st = await ui.evaluate(() => window.void.command("aiStatus"));
    const mockProv = st.providers.find((x) => x.name === "Local Mock LLM");
    assert.ok(mockProv, "Local Mock LLM should appear in providers list");
    assert.equal(mockProv.hasKey, true);
    assert.equal(mockProv.encrypted || st.encrypted, true, "safeStorage encryption should be active on Windows");
    assert.ok(!JSON.stringify(st).includes(sentinel), "plaintext key leaked in aiStatus!");
    assert.ok(mockProv.maskedKey.includes("7777") && !mockProv.maskedKey.includes("DPAPI"), "key not masked properly");

    // Verify no plaintext leak on disk
    const cfgRaw = fs.readFileSync(path.join(tmp, "VOID Profile", "ai-providers.json"), "utf8");
    const stateRaw = fs.existsSync(path.join(tmp, "VOID Profile", "state.json")) ? fs.readFileSync(path.join(tmp, "VOID Profile", "state.json"), "utf8") : "";
    const binRaw = fs.readFileSync(path.join(tmp, "VOID Profile", "ai-secrets.bin"), "utf8");
    assert.ok(!cfgRaw.includes(sentinel), "plaintext key leaked in ai-providers.json");
    assert.ok(!stateRaw.includes(sentinel), "plaintext key leaked in state.json");
    assert.ok(!binRaw.includes(sentinel), "plaintext key leaked in encrypted ai-secrets.bin");
    console.log("  PASS  Real Electron safeStorage DPAPI encryption verified (0 plaintext leaks)");

    // 3. Refresh models & Test Connection (real generation probe)
    await ui.locator(`[data-act="aiRefreshProv"][data-val="${mockProv.id}"]`).click();
    await ui.waitForTimeout(450);
    await ui.locator(`[data-act="aiTestProv"][data-val="${mockProv.id}"]`).click();
    await ui.waitForTimeout(550);
    const cardText = await ui.locator(".aiProvCard", { hasText: "Local Mock LLM" }).innerText();
    assert.ok(cardText.includes("Connected"), `expected Connected badge, got: ${cardText}`);
    await ui.screenshot({ path: path.join(OUT, "ai-providers-connected.png") });
    console.log("  PASS  Refresh Models + real generation Connection Test -> Connected");

    // 4. Models tab
    await ui.locator('[data-act="aiTab"][data-val="models"]').click();
    await ui.waitForTimeout(250);
    const modelsText = await ui.locator(".aiTable").innerText();
    assert.ok(modelsText.includes("void-local-llm") && modelsText.includes("minimal-model"), "discovered models missing");
    assert.ok(modelsText.includes("32k"), "expected 32k context window for void-local-llm");
    assert.ok(modelsText.includes("—"), "expected — for unknown capabilities");
    await ui.screenshot({ path: path.join(OUT, "ai-models.png") });
    console.log("  PASS  Models tab shows real API metadata & — for unknown fields");

    // 5. Router tab
    await ui.locator('[data-act="aiTab"][data-val="router"]').click();
    await ui.waitForTimeout(250);
    await ui.selectOption('[data-ai-router="primaryProviderId"]', mockProv.id);
    await ui.waitForTimeout(200);
    await ui.fill('[data-ai-router="primaryModel"]', "void-local-llm");
    await ui.locator('[data-ai-router="primaryModel"]').blur();
    await ui.waitForTimeout(200);
    const taskRows = await ui.locator(".aiTaskRow").count();
    assert.equal(taskRows, 11, `expected 11 task routes, got ${taskRows}`);
    await ui.screenshot({ path: path.join(OUT, "ai-router.png") });
    console.log("  PASS  Router tab (primary model + 11 task routes)");

    // 6. Local AI tab + Local Only toggle
    await ui.locator('[data-act="aiTab"][data-val="local"]').click();
    await ui.waitForTimeout(250);
    await ui.locator('[data-act="aiToggleLocalOnly"]').click();
    await ui.waitForTimeout(250);
    await ui.screenshot({ path: path.join(OUT, "ai-local.png") });
    console.log("  PASS  Local AI tab + Local Only Mode enabled");

    // 7. Streaming in AI Drawer with Offline / Local AI badge
    await ui.evaluate(() => window.void.command("panel", ""));
    await ui.waitForTimeout(200);
    await ui.evaluate(() => toggleAiDrawer(true));
    await ui.waitForTimeout(300);
    const badgeTxt = await ui.locator("#aiDrawer .aiDrawerBadge.local").innerText();
    assert.ok(badgeTxt.includes("Offline / Local AI"), `missing Local Only badge: ${badgeTxt}`);
    await ui.evaluate(() => sendAiPrompt("Проверь поток", { task: "chat" }));
    await ui.waitForFunction(() => (aiState.messages || []).some((m) => m.role === "assistant" && m.content.includes("локальной модели")), null, { timeout: 10000 });
    await ui.waitForTimeout(250);
    const drawerText = await ui.locator("#aiDrawer").innerText();
    assert.ok(drawerText.includes("Потоковый ответ от локальной модели!"), `unexpected drawer reply: ${drawerText}`);
    await ui.screenshot({ path: path.join(OUT, "ai-drawer-streaming.png") });
    console.log("  PASS  AI Drawer displays Offline / Local AI badge & SSE streamed reply");

    // 8. Security & Usage tab
    await ui.evaluate(() => toggleAiDrawer(false));
    await ui.evaluate(() => window.void.command("panel", "ai"));
    await ui.waitForTimeout(250);
    await ui.locator('[data-act="aiTab"][data-val="security"]').click();
    await ui.waitForTimeout(300);
    await ui.screenshot({ path: path.join(OUT, "ai-security.png") });
    console.log("  PASS  Permissions & Usage tab rendered");

    // Delete key & confirm cleared
    await ui.evaluate((id) => window.void.command("aiSetKey", { provider: id, key: "" }), mockProv.id);
    const stAfterDel = await ui.evaluate(() => window.void.command("aiStatus"));
    assert.equal(stAfterDel.providers.find((x) => x.id === mockProv.id).hasKey, false);
    console.log("  PASS  API key deletion verified");

    // 9. Restart persistence check
    await app.close();
    app = null;
    const second = await launchApp(tmp);
    app = second.app;
    const st2 = await second.ui.evaluate(() => window.void.command("aiStatus"));
    assert.equal(st2.localOnly, true, "localOnly must persist across restart");
    assert.ok(st2.providers.some((x) => x.name === "Local Mock LLM"), "custom provider must persist across restart");
    assert.ok(st2.messages.some((m) => m.content.includes("локальной модели")), "chat history must persist across restart");
    assert.ok(st2.usage.totalRequests >= 2, "usage stats must persist across restart");
    console.log("  PASS  Full persistence across restart verified (providers, localOnly, history, usage)");

    assert.equal(pageErrors.length, 0, `page errors: ${pageErrors.join(" | ")}`);
    assert.equal(consoleErrors.length, 0, `console errors: ${consoleErrors.join(" | ")}`);
    console.log("\nALL AI UI CHECKS PASSED (0 console/page errors)");
  } catch (err) {
    exitCode = 1;
    console.error("FAIL:", err.stack || err.message);
  } finally {
    if (app) await app.close().catch(() => {});
    mock.server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(exitCode);
  }
})();
