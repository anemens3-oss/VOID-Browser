const { _electron } = require("playwright-core"),
  path = require("node:path"),
  fs = require("node:fs"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const delay = (n) => new Promise((r) => setTimeout(r, n));
const dir = path.resolve("release/Build-Logs"),
  profile = path.resolve(".tools/test-" + Date.now());
let app,
  page,
  errors = [];
const state = () => cmd("state"),
  cmd = (a, v) => page.evaluate(([a, v]) => window.void.command(a, v), [a, v]);
async function boot() {
  let start = Date.now();
  app = await _electron.launch({
    executablePath: path.resolve(
      process.argv[2] || ".tools/electron/electron.exe",
    ),
    args: [...(process.argv[2] ? [] : ["."]), "--user-data-dir=" + profile],
  });
  app.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  page = await app.firstWindow();
  await delay(200);
  console.log(
    "windows",
    app.windows().map((w) => w.url()),
  );
  page = app.windows().find((w) => w.url().endsWith("ui.html")) || page;
  console.log(
    "body",
    await page.evaluate(() => document.body.innerText.slice(0, 120)),
  );
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await page.waitForFunction(
    () => window.void && document.querySelector("#welcome article,#address"),
    null,
    { timeout: 10000 },
  );
  console.log(
    "UI ready ms",
    Date.now() - start,
    await app.evaluate(() => process.versions.chrome),
  );
}
async function wait(fn, n = 100) {
  for (let i = 0; i < n; i++) {
    let s = await state();
    if (fn(s)) return s;
    await delay(100);
  }
  throw Error("timeout " + String(fn));
}
const current = (s) => s.tabs.find((t) => t.id === s.activeId);
const loaded = () => wait((s) => !current(s).loading && current(s).url);
const metrics = async (name) => {
  await app.evaluate(({app})=>app.getAppMetrics());
  await delay(2000);
  const m = await app.evaluate(({ app }) => app.getAppMetrics());
  console.log(
    name,
    m.length,
    "processes, total working set MiB",
    Math.round(m.reduce((n, x) => n + x.memory.workingSetSize, 0) / 1024),
    "private MiB",Math.round(m.reduce((n,x)=>n+(x.memory.privateBytes||0),0)/1024),
    "CPU snapshot %",
    m.reduce((n, x) => n + x.cpu.percentCPUUsage, 0).toFixed(2),
  );
};
const server = http.createServer((req, res) => {
  if (req.url === "/file") {
    res.writeHead(200, {
      "Content-Disposition": 'attachment; filename="void.txt"',
    });
    res.end("VOID");
    return;
  }
  if (req.url === "/login") {
    res.setHeader("Set-Cookie", "test=ok; HttpOnly; SameSite=Lax");
    res.writeHead(302, { Location: "/account" });
    res.end();
    return;
  }
  let title =
    req.url === "/account"
      ? req.headers.cookie
        ? "signed"
        : "guest"
      : "Local " + req.url;
  res.setHeader("Content-Type", "text/html");
  res.end(
    "<title>wait</title><article><h1>Testing</h1><p>" +
      "Testing article content and multiple sentences. ".repeat(60) +
      '</p></article><a href="/login">login</a><script>document.title="' +
      title +
      '"</script>',
  );
});
async function run() {
  await boot();
  await page.locator("[data-act=welcome]").click();
  await page.waitForSelector("#address");
  await metrics("idle");
  let base = "http://127.0.0.1:" + server.address().port;
  async function go(url) {
    await cmd("go", url);
    await delay(150);
    return current(await loaded());
  }
  await page.fill("#address", base + "/login");
  await page.press("#address", "Enter");
  await wait((s) => current(s).title === "signed");
  await cmd("bookmark");
  assert.equal((await state()).bookmarks[0].url, base + "/account");
  console.log("PASS redirect, HTTP cookie login, JS, bookmark");
  assert((await cmd("read")).text.includes("Testing"));
  assert((await cmd("qr")).startsWith("data:image"));
  let orig = (await state()).activeId;
  const privateApp = await _electron.launch({
    executablePath: path.resolve(process.argv[2] || ".tools/electron/electron.exe"),
    args: [...(process.argv[2] ? [] : ["."]), "--void-private"],
  });
  try {
    const privatePage = await privateApp.firstWindow();
    await privatePage.evaluate((url) => window.void.command("go", url), base + "/account");
    await privatePage.waitForFunction(() => {
      const state = window.void.command("state");
      return Promise.resolve(state).then((s) => s.tabs.find((t) => t.id === s.activeId)?.title === "guest");
    }, null, { timeout: 10000 });
    await privatePage.evaluate((url) => window.void.command("go", url), base + "/secret");
  } finally {
    await privateApp.close();
  }
  assert(!(await state()).history.some((x) => x.url.endsWith("secret")));
  await go(base + "/second");
  await cmd("back");
  await wait((s) => current(s).title === "signed");
  await cmd("forward");
  await wait((s) => current(s).title === "Local /second");
  await cmd("reload");
  await loaded();
  await cmd("new");
  await go(base + "/third");
  await cmd("split", orig);
  let views = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].contentView.children.map((v) =>
      v.getBounds(),
    ),
  );
  console.log(views);
  assert(
    views.some((a) =>
      views.some((b) => a.x + a.width <= b.x && a.width > 200 && b.width > 200),
    ),
  );
  await cmd("split");
  await cmd("close");
  await cmd("undo");
  await loaded();
  await cmd("prefs", { zen: false, theme: "dark" });
  await cmd("prefs", { zen: true, theme: "system" });
  await cmd("create", "Work");
  await cmd("space", 0);
  console.log(
    "PASS reader QR private history back forward reload split restore workspaces",
  );
  let out = path.join(profile, "void.txt");
  await app.evaluate(
    ({ session }, out) =>
      session
        .fromPartition("persist:void")
        .once("will-download", (_, i) => i.setSavePath(out)),
    out,
  );
  await cmd("go", base + "/file");
  await wait((s) => s.downloads[0]?.status === "completed");
  assert.equal(fs.readFileSync(out, "utf8"), "VOID");
  console.log("PASS download");
  await cmd("select", orig);
  console.log("closing", current(await state()).url);
  await app.close();
  console.log("closed");
  await boot();
  await wait((s) => current(s).title === "Local /second");
  assert.equal((await state()).bookmarks.length, 1);
  assert.equal((await state()).downloads[0].name,"void.txt");
  console.log("PASS download record after restart")
  assert(
    !fs
      .readFileSync(path.join(profile, "state.json"), "utf8")
      .includes("/secret"),
  );
  console.log("PASS restart, bookmark, session, privacy");
  await cmd("new");
  for (let domain of [
    "www.google.com",
    "www.youtube.com",
    "github.com",
    "mail.google.com",
    "www.wikipedia.org",
    "www.reddit.com",
  ]) {
    let start = Date.now();
    await cmd("go", "https://" + domain + "/");
    try {
      await delay(600);
      let x = current(await wait((s) => !current(s).loading, 130));
      console.log(
        "SITE",
        domain,
        Date.now() - start,
        x.error || "",
        x.title.slice(0, 80),
        new URL(x.url).hostname,
      );
    } catch {
      console.log("TIMEOUT", domain);
    }
  }
  await cmd("close");
  for (let tab of (await state()).tabs) await cmd("close", tab.id);
  assert.equal((await state()).tabs.length, 1);
  for (let i = 1; i <= 20; i++) {
    if (i > 1) await cmd("new");
    await go(base + "/" + i);
    assert.equal((await state()).tabs.length, i);
    if (i === 10 || i === 20) await metrics(i + " local pages");
  }
  let start = Date.now();
  for (let x of (await state()).tabs.slice(-20)) await cmd("select", x.id);
  console.log("20 switches ms", Date.now() - start);
  assert.deepEqual(errors, []);
  console.log("PASS end");
}
server.listen(0, "127.0.0.1", () =>
  run()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(async () => {
      server.close();
      await app?.close();
    }),
);
