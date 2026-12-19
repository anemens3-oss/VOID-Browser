const fs = require("fs");
const path = require("path");

const srcDir = path.join(__dirname, "..", "src");
const read = (f) => fs.existsSync(path.join(srcDir, f)) ? fs.readFileSync(path.join(srcDir, f), "utf8") : "";

const mainText = read("main.js");
const uiFiles = ["ui.js", "extras.js", "center.js", "profile-surfaces.js", "gradient-editor.js", "ui.html"];
const uiAll = uiFiles.map(read).join("\n");
const popupText = read("popup.js");

const add = (map, name, file) => {
  if (!name || name.includes("${")) return;
  if (!map.has(name)) map.set(name, new Set());
  map.get(name).add(file);
};

const uiActs = new Map();
const directCmds = new Map();
for (const f of uiFiles) {
  const txt = read(f);
  let m;
  const r1 = /\b(?:btn|action)\(\s*["']([a-zA-Z0-9_:-]+)["']/g;
  while ((m = r1.exec(txt)) !== null) add(uiActs, m[1], f);
  const r2 = /data-act=["']([a-zA-Z0-9_:-]+)["']/g;
  while ((m = r2.exec(txt)) !== null) add(uiActs, m[1], f);
  const r3 = /\bcmd\(\s*["']([a-zA-Z0-9_:-]+)["']/g;
  while ((m = r3.exec(txt)) !== null) add(directCmds, m[1], f);
}

const popupOps = new Map();
{
  let m;
  const r1 = /\brow\(\s*["']([a-zA-Z0-9_:-]+)["']/g;
  while ((m = r1.exec(popupText)) !== null) add(popupOps, m[1], "popup.js");
  const r2 = /data-op=["']([a-zA-Z0-9_:-]+)["']/g;
  while ((m = r2.exec(popupText)) !== null) add(popupOps, m[1], "popup.js");
}

// Strict handler extraction: case "x": or === "x" or ["x"] or .has("x") or "x": (
const extractStrict = (text) => {
  const s = new Set();
  const res = [
    /\bcase\s+["']([a-zA-Z0-9_:-]+)["']\s*:/g,
    /===?\s*["']([a-zA-Z0-9_:-]+)["']/g,
    /["']([a-zA-Z0-9_:-]+)["']\s*:\s*(?:async\s*)?(?:\(|function)/g,
    /\b(?:if|&&|\|\|)\s*\(\s*[a-zA-Z0-9_.]+\s*===\s*["']([a-zA-Z0-9_:-]+)["']/g,
  ];
  for (const re of res) {
    let m;
    while ((m = re.exec(text)) !== null) s.add(m[1]);
  }
  // Object map entries like { new: ..., back: ... } inside command()/popup
  const arrRe = /\[([^\]]*["'][a-zA-Z0-9_:-]+["'][^\]]*)\]\.includes\(/g;
  let am;
  while ((am = arrRe.exec(text)) !== null) {
    const lr = /["']([a-zA-Z0-9_:-]+)["']/g;
    let lm;
    while ((lm = lr.exec(am[1])) !== null) s.add(lm[1]);
  }
  return s;
};

const strictUi = extractStrict(uiAll);
const strictMain = extractStrict(mainText);
// Also extract `if (a === "x")` / `const ops = { ... }` keys inside main.js command()
const cmdStart = mainText.indexOf("async function command(");
const cmdSlice = mainText.slice(cmdStart >= 0 ? cmdStart : 0);
const keyRe = /^\s*([a-zA-Z][a-zA-Z0-9_]*)\s*:\s*(?:async\s*)?(?:\(|function|=>)/gm;
let km;
while ((km = keyRe.exec(cmdSlice)) !== null) strictMain.add(km[1]);

// Also find switch/case and object maps with `key: value` inside `handlers` or `actions`
const localPopStrict = extractStrict(popupText);

// Check main.js ipc popup-action forwarding
const popIdx = mainText.indexOf('"popup-action"');
const popSlice = popIdx >= 0 ? mainText.slice(popIdx, popIdx + 6000) : "";
const strictPopMain = extractStrict(popSlice);

const suspectActs = [];
for (const [name, files] of [...uiActs.entries()].sort()) {
  if (!strictUi.has(name) && !strictMain.has(name)) {
    suspectActs.push({ name, files: [...files] });
  }
}

const suspectCmds = [];
for (const [name, files] of [...directCmds.entries()].sort()) {
  if (!strictMain.has(name)) {
    suspectCmds.push({ name, files: [...files] });
  }
}

const suspectPopOps = [];
for (const [name, files] of [...popupOps.entries()].sort()) {
  if (!strictPopMain.has(name) && !strictMain.has(name) && !localPopStrict.has(name)) {
    suspectPopOps.push({ name, files: [...files] });
  }
}

// Check if popup-action passes op straight to command(op, val)
const popForwardsToCmd = /command\(\s*op\s*,/.test(popSlice);

console.log(JSON.stringify({
  uiActCount: uiActs.size,
  directCmdCount: directCmds.size,
  popupOpCount: popupOps.size,
  popForwardsToCmd,
  suspectActs,
  suspectCmds,
  suspectPopOps,
}, null, 2));
