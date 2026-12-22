(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VoidWidgetState = api;
})(globalThis, function () {
  const kinds = ["clock", "world", "timer", "stopwatch", "calendar", "notes", "weather"];
  const zones = ["UTC", ...(Intl.supportedValuesOf?.("timeZone") || [])];
  const zoneSet = new Set(zones);
  const clamp = (v, min, max, fallback) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : fallback;
  const defaults = () => ({
    enabled: { world: false, timer: false, stopwatch: false, calendar: false, notes: false },
    order: [...kinds], position: "right", scale: 100, opacity: 90, background: "#25282b",
    fill: true, animations: false, clockStyle: "digital", clockColor: "#f5e4ce", horizontal: true, dockNative: false,
    zones: [{ name: "UTC", zone: "UTC" }], notes: "",
    timer: { duration: 1500000, remaining: 1500000, deadline: 0, status: "idle" },
    stopwatch: { elapsed: 0, started: 0 },
  });
  function clean(input = {}) {
    const d = defaults(), x = input && typeof input === "object" ? input : {};
    for (const k of Object.keys(d.enabled)) d.enabled[k] = x.enabled?.[k] === true;
    if (Array.isArray(x.order)) d.order = [...new Set([...x.order.filter(k => kinds.includes(k)), ...kinds])];
    if (["left", "right", "bottom"].includes(x.position)) d.position = x.position;
    d.scale = clamp(x.scale ?? d.scale, 75, 130, d.scale);
    d.opacity = clamp(x.opacity ?? d.opacity, 25, 100, d.opacity);
    for (const k of ["fill", "animations", "horizontal", "dockNative"]) if (typeof x[k] === "boolean") d[k] = x[k];
    for (const k of ["background", "clockColor"]) if (/^#[0-9a-f]{6}$/i.test(x[k] || "")) d[k] = x[k];
    if (["digital", "compact", "analog"].includes(x.clockStyle)) d.clockStyle = x.clockStyle;
    if (Array.isArray(x.zones)) d.zones = x.zones.filter(z => zoneSet.has(z?.zone)).slice(0, 12)
      .map(z => ({ name: String(z.name || z.zone).slice(0, 48), zone: z.zone }));
    d.notes = String(x.notes || "").slice(0, 20000);
    const t = x.timer || {}, sw = x.stopwatch || {};
    d.timer = { duration: clamp(t.duration ?? d.timer.duration, 1000, 86400000, d.timer.duration),
      remaining: clamp(t.remaining ?? d.timer.remaining, 0, 86400000, d.timer.remaining),
      deadline: clamp(t.deadline || 0, 0, 8640000000000000, 0),
      status: ["idle", "running", "paused", "done"].includes(t.status) ? t.status : "idle" };
    d.stopwatch = { elapsed: clamp(sw.elapsed || 0, 0, 8640000000000000, 0),
      started: clamp(sw.started || 0, 0, 8640000000000000, 0) };
    return d;
  }
  function remaining(timer, now = Date.now()) {
    return timer.status === "running" ? Math.max(0, timer.deadline - now) : timer.remaining;
  }
  function elapsed(stopwatch, now = Date.now()) {
    return stopwatch.elapsed + (stopwatch.started ? Math.max(0, now - stopwatch.started) : 0);
  }
  const formatters = new Map();
  function clockText(date, zone, is24) {
    const key = (zone || "local") + "|" + !!is24;
    if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat(is24 ? "ru-RU" : "en-US", {
      timeZone: zone || undefined, hour: "2-digit", minute: "2-digit", hour12: !is24,
    }));
    return formatters.get(key).format(date);
  }
  return { kinds, zones, defaults, clean, remaining, elapsed, clockText };
});
