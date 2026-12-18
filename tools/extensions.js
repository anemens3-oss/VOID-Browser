const fs = require("fs"),
  crypto = require("crypto");
const list = [
  [
    "focus",
    "Фокус",
    "Чтение",
    "Убирает боковые блоки и навигацию внутри статей.",
    "article aside, article nav, article footer{display:none!important} article{max-width:760px!important;margin-inline:auto!important}",
  ],
  [
    "links",
    "Маркер ссылок",
    "Доступность",
    "Подчёркивает ссылки и увеличивает отступ под текстом.",
    "a[href]{text-decoration:underline!important;text-underline-offset:4px!important;text-decoration-thickness:2px!important}",
  ],
  [
    "contrast",
    "Монохром",
    "Оформление",
    "Переводит изображения и видео в оттенки серого.",
    "img,video{filter:grayscale(1)!important}",
  ],
];
let data = list.map(([id, name, cat, desc, css]) => {
  let dir = "src/addons/" + id;
  fs.mkdirSync(dir, { recursive: true });
  let files = {
    "manifest.json": JSON.stringify({
      name,
      version: "1.0.0",
      manifest_version: 3,
      permissions: ["storage"],
      content_scripts: [
        { matches: ["https://*/*", "http://*/*"], js: ["page.js"] },
      ],
      action: { default_popup: "options.html" },
      options_page: "options.html",
      background: { service_worker: "worker.js" },
    }),
    "worker.js": "chrome.storage.local.set({worker:true})",
    "page.js":
      "const style=document.createElement('style');style.id='void-" +
      id +
      "';style.textContent=" +
      JSON.stringify(css) +
      ";document.documentElement.append(style);chrome.storage.local.get({paused:false}).then(x=>style.disabled=x.paused);chrome.storage.onChanged.addListener(ch=>{if(ch.paused)style.disabled=ch.paused.newValue})",
    "options.html":
      "<!doctype html><meta charset=utf-8><title>" +
      name +
      "</title><style>body{font:16px system-ui;margin:32px;color-scheme:light dark}</style><h2>" +
      name +
      '</h2><label><input type=checkbox> Приостановить эффект</label><script src="options.js"></script>',
    "options.js":
      "const input=document.querySelector('input'); chrome.storage.local.get({paused:false,worker:false}).then(x=>{input.checked=x.paused;input.dataset.worker=x.worker}); input.onchange=()=>chrome.storage.local.set({paused:input.checked})",
  };
  let hashes = {};
  for (let [f, body] of Object.entries(files)) {
    fs.writeFileSync(dir + "/" + f, body);
    hashes[f] = crypto.createHash("sha256").update(body).digest("hex");
  }
  return { id, name, cat, desc, hashes, version: "1.0.0" };
});
fs.writeFileSync("src/addons.json", JSON.stringify(data, null, 2));
