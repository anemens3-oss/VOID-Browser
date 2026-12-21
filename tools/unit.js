const assert = require("node:assert/strict"),
  { profile, address, clean } = require("../src/profile");
const p = profile({
  spaces: [
    { name: "a", wall: "art-21" },
    { name: "b", wall: "../../invalid" },
  ],
  tabs: [{ url: "javascript:abc", space: 12 }],
  favorites: [2, "abc"],
});
assert.deepEqual(p.favorites, [2]);
assert.equal(p.spaces[0].wall, "art-21");
assert.equal(p.spaces[1].wall, "");
assert.equal(p.tabs[0].url, "");
assert.equal(p.tabs[0].space, 0);
assert.equal(address("file:///x", p.prefs, false), "");
assert.equal(clean({ width: 900 }).width, 340);
assert.equal(clean({ zen: false }).zen, false);
assert.equal(clean({ braveToolbarHidden: true }).braveToolbarHidden, true);
assert.equal(clean({ braveToolbarHidden: "true" }).braveToolbarHidden, false);
assert.equal(
  address("!g hello", p.prefs, true),
  "https://www.google.com/search?q=hello",
);
console.log(
  "PASS profile validation, workspace bounds, URL handling, shortcut",
);
