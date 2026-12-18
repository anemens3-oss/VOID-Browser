const { execFileSync } = require("node:child_process"),
  fs = require("node:fs"),
  http = require("node:http");
const adb = (...args) =>
  execFileSync("adb", ["-s", "emulator-5576", ...args], {
    timeout: 20000,
    maxBuffer: 5000000,
  });
const sh = (...a) => adb("shell", ...a).toString(),
  wait = (n) => new Promise((r) => setTimeout(r, n));
async function shot(name) {
  await wait(1300);
  fs.writeFileSync(
    "release/Build-Logs/" + name + ".png",
    adb("exec-out", "screencap", "-p"),
  );
}
async function tap(label) {
  await wait(1000);
  sh("uiautomator", "dump", "/sdcard/void-test.xml");
  let xml = sh("cat", "/sdcard/void-test.xml");
  let nodes = [
    ...xml.matchAll(
      /text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g,
    ),
  ];
  let hit =
    nodes.find((x) => x[1] === label) ||
    nodes.find((x) => x[1].toLowerCase().includes(label.toLowerCase()));
  if (!hit)
    throw Error(
      "Missing " +
        label +
        " " +
        nodes
          .map((x) => x[1])
          .join("|")
          .slice(0, 320),
    );
  sh(
    "input",
    "tap",
    String(Math.round((+hit[2] + +hit[4]) / 2)),
    String(Math.round((+hit[3] + +hit[5]) / 2)),
  );
  console.log("tap", label);
}
const srv = http.createServer((req, res) => {
  if (req.url.endsWith(".txt")) {
    res.writeHead(200, {
      "Content-Disposition": 'attachment; filename="void.txt"',
      "Content-Type": "application/octet-stream",
    });
    res.end("VOID mobile download");
    return;
  }
  res.setHeader("content-type", "text/html");
  res.end(
    '<meta name="viewport" content="width=device-width"><title>VOID demo</title><a style="display:block;height:200px;font-size:30px" href="/void.txt">Download</a><script>document.body.append("JS ok")</script>',
  );
});
async function run() {
  adb("reverse", "tcp:18729", "tcp:18729");
  sh(
    "am",
    "start",
    "-W",
    "-a",
    "android.intent.action.VIEW",
    "-d",
    "http://127.0.0.1:18729/",
    "-n",
    "space.voidbrowser/.MainActivity",
  );
  await wait(4800);
  await shot("android-js");
  sh("input", "tap", "280", "480");
  await shot("android-download");
  await tap("Сохранить");
  await wait(1800);
  console.log("File:", sh("cat", "/sdcard/Download/void.txt"));
  sh("input", "tap", "991", "2210");
  await tap("Добавить в закладки");
  await wait(800);
  sh("input", "tap", "991", "2210");
  await tap("Закладки");
  await shot("android-bookmarks");
  sh("input", "keyevent", "4");
  await wait(700);
  sh("input", "tap", "991", "2210");
  await tap("Инкогнито");
  await shot("android-private");
  console.log(
    sh("dumpsys", "meminfo", "space.voidbrowser").match(/TOTAL PSS:.*/)?.[0],
  );
}
srv.listen(18729, "127.0.0.1", () =>
  run()
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => {
      adb("reverse", "--remove", "tcp:18729");
      srv.close();
    }),
);
