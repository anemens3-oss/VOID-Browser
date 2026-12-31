const { net, app } = require("electron");
const native =
  process.platform === "win32" &&
  Number(require("os").release().split(".")[2]) >= 22621;
let applied = false;
const weatherCache = new Map();
const weatherPending = new Map();
const weatherDescriptions = (code) => code === 0 ? "Ясно" : code <= 3 ? "Облачно" : code <= 48 ? "Туман" : code <= 67 ? "Дождь" : code <= 77 ? "Снег" : code <= 82 ? "Ливень" : code <= 86 ? "Снегопад" : "Гроза";
exports.backdrop = (win, p) => {
  // Real Windows 11 Desktop Acrylic glass when p.glass is enabled so the PC desktop
  // actually shows through glass sidebars/tab bars (not just the in-app wallpaper!).
  const wantAcrylic = Boolean(native && p && p.glass);
  const light = Boolean(
    p && (p.theme === "light" || ["Light", "Paper"].includes(p.style)),
  );
  try {
    if (wantAcrylic) {
      win.setBackgroundColor("#00000000");
      win.setBackgroundMaterial("acrylic");
      applied = true;
    } else {
      if (applied) {
        win.setBackgroundMaterial("none");
        applied = false;
      }
      win.setBackgroundColor(light ? "#e5e7e8" : "#111318");
    }
  } catch {
    applied = false;
    try { win.setBackgroundColor(light ? "#e5e7e8" : "#111318"); } catch {}
  }
};
exports.material = () =>
  applied
    ? "Acrylic (рабочий стол)"
    : native
      ? "Solid"
      : "Solid · Acrylic требует Windows 11 22H2+";
exports.stats = () => {
  let m = app.getAppMetrics();
  return {
    processes: m.length,
    working: Math.round(
      m.reduce((n, x) => n + x.memory.workingSetSize, 0) / 1024,
    ),
    cpu: m.reduce((n, x) => n + x.cpu.percentCPUUsage, 0).toFixed(2),
    gpu: app.getGPUFeatureStatus().gpu_compositing,
  };
};
exports.weather = async (city, unit) => {
  if (!city) return { error: "Укажите город в P · A · E · S Studio" };
  const key = city.toLocaleLowerCase("ru") + "|" + unit;
  const old = weatherCache.get(key);
  if (old && Date.now() - old.time < (old.ttl || 15 * 60 * 1000)) return old.value;
  if (weatherPending.has(key)) return weatherPending.get(key);
  const task = (async () => { try {
    const geocode = await net.fetch("https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(city) + "&count=1&language=ru", { credentials:"omit", signal:AbortSignal.timeout(9000) });
    if (!geocode.ok) throw Error("Сервис поиска города недоступен");
    const place = (await geocode.json()).results?.[0];
    if (!place) return { error:"Город не найден. Проверьте название в P · A · E · S Studio." };
    const url = "https://api.open-meteo.com/v1/forecast?latitude=" + place.latitude + "&longitude=" + place.longitude + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m&forecast_hours=4&temperature_unit=" + (unit === "F" ? "fahrenheit" : "celsius") + "&timezone=auto";
    const response = await net.fetch(url, { credentials:"omit", signal:AbortSignal.timeout(9000) });
    if (!response.ok) throw Error("Сервис погоды недоступен");
    const data = await response.json();
    if (!Number.isFinite(data.current?.temperature_2m)) throw Error("Сервис погоды вернул неполные данные");
    const value = {
      city:place.name,
      temperature:Math.round(data.current.temperature_2m),
      feels:Math.round(data.current.apparent_temperature),
      humidity:Math.round(data.current.relative_humidity_2m),
      wind:Math.round(data.current.wind_speed_10m),
      description:weatherDescriptions(data.current.weather_code),
      code:data.current.weather_code,
      forecast:(data.hourly?.temperature_2m || []).slice(1,4).map(Math.round),
    };
    weatherCache.set(key, {time:Date.now(), value});
    return value;
  } catch (error) {
    const value = old?.value ? {...old.value, stale:true} : {error:"Не удалось загрузить погоду. Проверьте соединение и повторите позже."};
    weatherCache.set(key, {time:Date.now(), value, ttl:60000});
    return value;
  } })();
  weatherPending.set(key, task);
  try { return await task; } finally { weatherPending.delete(key); }
};
let controller;
exports.amo = async (q) => {
  controller?.abort();
  controller = new AbortController();
  try {
    const r = await net.fetch(
      "https://addons.mozilla.org/api/v5/addons/search/?type=extension&page_size=12&lang=en-US&q=" +
        encodeURIComponent(String(q).slice(0, 100)),
      {
        credentials: "omit",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(12000),
        ]),
      },
    );
    const val = (x) =>
      typeof x === "string"
        ? x
        : x?.["en-US"] || Object.values(x || {})[0] || "";
    return (await r.json()).results
      .filter((x) => x.url.startsWith("https://addons.mozilla.org/"))
      .map((x) => ({
        name: val(x.name),
        url: x.url,
        desc: val(x.summary),
        author: x.authors.map((a) => a.name).join(", "),
        version: x.current_version.version,
        date: x.last_updated.slice(0, 10),
        android: !!x.current_version.compatibility.android,
        stars: x.ratings.average.toFixed(1),
        reviews: x.ratings.count,
        permissions: x.current_version.file.permissions || [],
      }));
  } catch {
    return null;
  }
};
