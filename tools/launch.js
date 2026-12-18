const { _electron } = require("playwright-core"),
  path = require("node:path");
(async () => {
  let app = await _electron.launch({
    executablePath: path.resolve(".tools/electron/electron.exe"),
    args: [".", "--user-data-dir=" + path.resolve(".tools/test-early")],
  });
  try {
    let page = await app.firstWindow();
    console.log(
      await page.title(),
      await app.evaluate(() => process.versions.chrome),
    );
    console.log(await page.evaluate(() => window.void.command("state")));
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
