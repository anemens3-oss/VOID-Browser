const fs = require("node:fs"),
  { PNG } = require("pngjs");
const icons = {};
for (const name of "audio-lines play pause skip-forward skip-back volume-x volume-2 puzzle user-round image heart shuffle compass keyboard plus x arrow-left arrow-right rotate-cw house star search settings panels-top-left panel-left panel-left-close panel-left-open history download lock-keyhole shield-check ellipsis bookmark book-open columns-2 picture-in-picture-2 qr-code palette pin glasses globe folder folder-open trash-2 check chevron-down arrow-up arrow-down clock-3 copy triangle-alert list-filter".split(
  " ",
)) {
  icons[name] = fs
    .readFileSync("node_modules/lucide-static/icons/" + name + ".svg", "utf8")
    .replace(/<!--[\s\S]*?-->/g, "");
}
fs.writeFileSync("src/icons.js", "const icons=" + JSON.stringify(icons));
for (const [pkg, file] of [
  ["lucide-static", "LICENSE"],
  ["@mozilla/readability", "LICENSE.md"],
]) {
  let dir = "node_modules/" + pkg + "/";
  fs.copyFileSync(
    dir + (fs.existsSync(dir + file) ? file : "LICENSE"),
    "src/" + pkg.split("/").pop() + ".LICENSE",
  );
}
fs.copyFileSync(
  "node_modules/@mozilla/readability/Readability.js",
  "src/Readability.js",
);
const mark = PNG.sync.read(fs.readFileSync("src/void-mark.png"));
const png = new PNG({ width: 256, height: 256 });
for (let y = 0; y < 112; y++) for (let x = 0; x < 230; x++) {
  const sx = Math.floor(x * mark.width / 230), sy = Math.floor(y * mark.height / 112);
  const si = (sy * mark.width + sx) * 4, di = ((y + 72) * 256 + x + 13) * 4;
  for (let k = 0; k < 3; k++) png.data[di + k] = Math.min(255, Math.max(90, mark.data[si + k] * 1.5));
  png.data[di + 3] = mark.data[si + 3];
}
let data = PNG.sync.write(png),
  hdr = Buffer.alloc(22);
hdr[2] = hdr[4] = hdr[10] = hdr[14 + 4] = 1;
hdr[12] = 32;
hdr.writeUInt32LE(data.length, 14);
hdr.writeUInt32LE(22, 18);
fs.mkdirSync("android/app/src/main/res/drawable-nodpi", { recursive: true });
fs.writeFileSync("android/app/src/main/res/drawable-nodpi/void_icon.png", data);
// Windows uses the approved, multi-resolution logo 1.
fs.copyFileSync("src/branding/void-logo-1.ico", "src/void.ico");
