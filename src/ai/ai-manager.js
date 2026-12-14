(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AIManager(options) {
  options = options || {};
  this.core = new ns.AICore(options);
  this.countries = new ns.CountryRegistry(options.countryRegistry || {});
  this.decisionHistory = new ns.DecisionHistory(options.decisionHistory || {});\n  this.core.resources = this.core.resources || new ns.ResourceManager();\n  this.core.registerModule("economy", ns.EconomyAI.handleRequest);
  this.batchSize = Math.max(1, Number(options.batchSize) || 8);
  this.mode = options.mode || "balanced";
  this.performance = { lastBatchMs: 0, processed: 0, failed: 0, deferred: 0 };
}
AIManager.prototype.registerCountry = function (countryData) {\n  var country = this.countries.add(countryData);\n  this.core.resources.setBalance(country.countryId, Math.max(0, Number(country.economy.budget) || 0));\n  return country;\n};
AIManager.prototype.getCountry = function (countryId) { return this.countries.get(countryId); };
AIManager.prototype.updateCountryDomain = function (countryId, domain, patch, actorModule) {\n  var result = this.countries.updateDomain(countryId, domain, patch, actorModule);\n  if (result.success && domain === "economy" && patch && patch.budget !== undefined) {\n    this.core.resources.setBalance(countryId, Math.max(0, Number(patch.budget) || 0));\n  }\n  return result;\n};
AIManager.prototype.listCountryIds = function () { return this.countries.listIds(); };
AIManager.prototype.evaluateCountryDecision = function (countryId, decisionType, candidates, context) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  var result = ns.DecisionEngine.choose(candidates, country.aiProfile, context || {});
  if (result.selected) {
    var saved = this.decisionHistory.create({
      countryId: countryId,
      module: context && context.module ? context.module : "core",
      type: decisionType || "general",
      reason: result.reason,
      alternatives: result.alternatives,
      status: "pending_review",
      summary: result.selected.description || result.selected.id || decisionType || "decision"
    });
    if (!saved.success) return { status: "failure", reason: saved.reason };
    result.decisionId = saved.record.decisionId;
  }
  return result;
};
AIManager.prototype.updateDecisionStatus = function (decisionId, status, details) {
  return this.decisionHistory.updateStatus(decisionId, status, details);
};
AIManager.prototype.getCountryDecisionHistory = function (countryId) {
  return this.decisionHistory.listByCountry(countryId);
};
AIManager.prototype.registerModule = function (name, handler) {
  this.core.registerModule(name, handler);
};
AIManager.prototype.submit = function (requestData) {
  var request = ns.MessageFormat.createRequest(requestData);
  if (request.module === "economy" && request.countryId) {
    var country = this.countries.get(request.countryId);
    if (!country) return { request: request, response: ns.MessageFormat.createResponse(request, "failure", null, "country_not_found") };
    request.payload = ns.CountryProfile.clone(request.payload || {});
    if (!request.payload.economy) request.payload.economy = country.economy;
  }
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