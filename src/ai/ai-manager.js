(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AIManager(options) {
  options = options || {};
  this.core = new ns.AICore(options);
  this.countries = new ns.CountryRegistry(options.countryRegistry || {});
  this.batchSize = Math.max(1, Number(options.batchSize) || 8);
  this.mode = options.mode || "balanced";
  this.performance = { lastBatchMs: 0, processed: 0, failed: 0, deferred: 0 };
}
AIManager.prototype.registerCountry = function (countryData) { return this.countries.add(countryData); };
AIManager.prototype.getCountry = function (countryId) { return this.countries.get(countryId); };
AIManager.prototype.updateCountryDomain = function (countryId, domain, patch, actorModule) { return this.countries.updateDomain(countryId, domain, patch, actorModule); };
AIManager.prototype.listCountryIds = function () { return this.countries.listIds(); };
AIManager.prototype.registerModule = function (name, handler) {
  this.core.registerModule(name, handler);
};
AIManager.prototype.submit = function (requestData) {
  var request = ns.MessageFormat.createRequest(requestData);
  return { request: request, response: this.core.submit(request) };
};
AIManager.prototype.setMode = function (mode) {
  if (mode !== "light" && mode !== "balanced" && mode !== "fast") throw new Error("Unknown performance mode.");
  this.mode = mode;
  this.batchSize = mode === "light" ? 3 : mode === "fast" ? 16 : 8;
};
AIManager.prototype.process = function (context) {
  var started = Date.now(), results = this.core.processBatch(this.batchSize, context || {}), self = this;
  this.performance.lastBatchMs = Date.now() - started;
  results.forEach(function (result) {
    self.performance.processed += 1;
    if (result.status === "failure") self.performance.failed += 1;
    if (result.status === "deferred") self.performance.deferred += 1;
  });
  return results;
};
AIManager.prototype.getStatus = function () {
  return {
    mode: this.mode,
    queued: this.core.priority.size(),
    performance: {
      lastBatchMs: this.performance.lastBatchMs,
      processed: this.performance.processed,
      failed: this.performance.failed,
      deferred: this.performance.deferred
    }
  };
};
ns.AIManager = AIManager;
ns.manager = ns.manager || new AIManager();
}(typeof window !== "undefined" ? window : this));