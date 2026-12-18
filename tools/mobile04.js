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
async function run(){
sh("input","tap","991","2210")
await tap("Расширения")
await tap("Установленные")
await shot("amo-list")
await tap("Dark Reader")
await shot("amo-actions")
sh("input","keyevent","4")
await wait(800)
sh("input","tap","755","2210")
await shot("grid04")
await tap("Новая")
await shot("home04")
await tap("Оформление")
await shot("prefs04")
sh("input","keyevent","4")
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
