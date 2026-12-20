/* API Adapter Registry — plug in new formats without modifying routing or UI logic. */
const openai = require("./openai");
const anthropic = require("./anthropic");
const gemini = require("./gemini");
const cohere = require("./cohere");

const ADAPTERS = Object.freeze({
  openai,
  anthropic,
  gemini,
  cohere,
});

function getAdapter(format) {
  return ADAPTERS[format] || null;
}

module.exports = { ADAPTERS, getAdapter };
