const assert = require("node:assert/strict");
const W = require("../src/widget-state");
const instant = new Date("2026-01-15T12:00:00Z");
assert.equal(W.clockText(instant, "UTC", true), "12:00");
assert.equal(W.clockText(instant, "Europe/Berlin", true), "13:00");
assert.equal(W.clockText(new Date("2026-07-15T12:00:00Z"), "Europe/Berlin", true), "14:00");
assert.equal(W.clockText(instant, "Asia/Tokyo", true), "21:00");
assert.equal(W.remaining({status:"running",deadline:5000}, 2000), 3000);
assert.equal(W.remaining({status:"paused",remaining:1200}, 9999), 1200);
assert.equal(W.elapsed({elapsed:1000,started:2000}, 3500), 2500);
const clean = W.clean({ zones:[{zone:"invalid"},{name:"Tokyo",zone:"Asia/Tokyo"}],
  order:["notes","notes","invalid"], scale:999, notes:"x".repeat(22000), enabled:{notes:true} });
assert.deepEqual(clean.zones, [{name:"Tokyo",zone:"Asia/Tokyo"}]);
assert.equal(clean.order[0], "notes");
assert.equal(new Set(clean.order).size, W.kinds.length);
assert.equal(clean.scale, 130);
assert.equal(clean.notes.length, 20000);
assert.equal(clean.enabled.notes, true);
console.log("Widget state, time zones, DST and limits passed");
