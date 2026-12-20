/* Thin compatibility wrapper — all AI functionality now lives in src/ai-core/. */
const { VoidAICore, PROVIDER_CATALOG, CATALOG_MAP, STATUS } = require("./ai-core");

module.exports = {
  VoidAI: VoidAICore,
  VoidAICore,
  PROVIDERS: CATALOG_MAP,
  PROVIDER_CATALOG,
  STATUS,
};
