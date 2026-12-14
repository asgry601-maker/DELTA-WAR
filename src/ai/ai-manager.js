(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AIManager(options) {
  options = options || {};
  this.core = new ns.AICore(options);
  this.countries = new ns.CountryRegistry(options.countryRegistry || {});
  this.decisionHistory = new ns.DecisionHistory(options.decisionHistory || {});
  this.relationships = new ns.DiplomacyAI.RelationshipRegistry();
  this.events = new ns.EventSystem(options.events || {});\n  this.news = new ns.NewsEngine(options.news || {});
  this.eventRequests = {};
  this.batchSize = Math.max(1, Number(options.batchSize) || 8);
  this.mode = options.mode || "balanced";
  this.performance = { lastBatchMs: 0, processed: 0, failed: 0, deferred: 0 };
  this.core.registerModule("economy", ns.EconomyAI.handleRequest);
  this.core.registerModule("diplomacy", ns.DiplomacyAI.handleRequest);
  this.core.registerModule("military", ns.MilitaryAI.handleRequest);
}
AIManager.prototype.registerCountry = function (countryData) {
  var country = this.countries.add(countryData);
  this.core.resources.setBalance(country.countryId, Math.max(0, Number(country.economy.budget) || 0));
  return country;
};
AIManager.prototype.getCountry = function (countryId) { return this.countries.get(countryId); };
AIManager.prototype.updateCountryDomain = function (countryId, domain, patch, actorModule) {
  var result = this.countries.updateDomain(countryId, domain, patch, actorModule);
  if (result.success && domain === "economy" && patch && patch.budget !== undefined) {
    this.core.resources.setBalance(countryId, Math.max(0, Number(patch.budget) || 0));
  }
  return result;
};
AIManager.prototype.listCountryIds = function () { return this.countries.listIds(); };
AIManager.prototype.setRelationship = function (data) { return this.relationships.set(data); };
AIManager.prototype.getRelationship = function (countryA, countryB) { return this.relationships.get(countryA, countryB); };
AIManager.prototype.evaluateDiplomaticProposal = function (countryId, otherCountryId, proposal) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  var relationship = this.relationships.get(countryId, otherCountryId);
  var evaluation = ns.DiplomacyAI.assessProposal(country, relationship, proposal);
  var saved = this.decisionHistory.create({
    countryId: countryId, module: "diplomacy", type: proposal && proposal.type || "proposal",
    importance: 60, reason: evaluation.reason, alternatives: [],
    status: "pending_review", summary: "Diplomatic proposal assessment: " + (proposal && proposal.type || "unknown")
  });
  if (!saved.success) return { status: "failure", reason: saved.reason };
  evaluation.decisionId = saved.record.decisionId;
  return evaluation;
};
AIManager.prototype.evaluateCountryDecision = function (countryId, decisionType, candidates, context) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  var result = ns.DecisionEngine.choose(candidates, country.aiProfile, context || {});
  if (result.selected) {
    var saved = this.decisionHistory.create({
      countryId: countryId, module: context && context.module ? context.module : "core",
      type: decisionType || "general", reason: result.reason,
      alternatives: result.alternatives, status: "pending_review",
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
AIManager.prototype.registerModule = function (name, handler) { this.core.registerModule(name, handler); };
AIManager.prototype.analyzeCountryEconomy = function (countryId) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  return { status: "success", report: ns.EconomyAI.analyze(country.economy) };
};
AIManager.prototype.planCountryBudget = function (countryId, policy) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  return { status: "success", plan: ns.EconomyAI.planBudget(country.economy, policy) };
};
AIManager.prototype.analyzeCountryMilitary = function (countryId) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  return { status: "success", report: ns.MilitaryAI.analyze(country.military) };
};
AIManager.prototype.planCountryMilitaryBudget = function (countryId, policy) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  return { status: "success", plan: ns.MilitaryAI.planBudget(country.economy, country.military, policy) };
};
AIManager.prototype.submit = function (requestData) {
  var request = ns.MessageFormat.createRequest(requestData);
  if ((request.module === "economy" || request.module === "diplomacy" || request.module === "military") && request.countryId) {
    var country = this.countries.get(request.countryId);
    if (!country) return { request: request, response: ns.MessageFormat.createResponse(request, "failure", null, "country_not_found") };
    request.payload = ns.CountryProfile.clone(request.payload || {});
    if (request.module === "economy" && !request.payload.economy) request.payload.economy = country.economy;
    if (request.module === "diplomacy" && !request.payload.country) request.payload.country = country;
    if (request.module === "diplomacy" && request.payload.otherCountryId && !request.payload.relationship) {
      request.payload.relationship = this.relationships.get(request.countryId, request.payload.otherCountryId);
    }
    if (request.module === "military") {
      if (!request.payload.military) request.payload.military = country.military;
      if (!request.payload.economy) request.payload.economy = country.economy;
    }
  }
  return { request: request, response: this.core.submit(request) };
};
AIManager.prototype.createEvent = function (data) {\n  var result = this.events.create(data);\n  if (result.success) result.news = this.news.createFromEvent(result.event);\n  return result;\n};
AIManager.prototype.getEvent = function (eventId) { return this.events.get(eventId); };
AIManager.prototype.listEvents = function (filters) { return this.events.list(filters); };\nAIManager.prototype.getNews = function (newsId) { return this.news.get(newsId); };\nAIManager.prototype.listNews = function (filters) { return this.news.list(filters); };\nAIManager.prototype.getNewsForEvent = function (eventId) { return this.news.listForEvent(eventId); };\nAIManager.prototype.markNewsRead = function (newsId) { return this.news.markRead(newsId); };\nAIManager.prototype.markAllNewsRead = function (category) { return this.news.markAllRead(category); };\nAIManager.prototype.getUnreadNewsCounts = function () { return this.news.getUnreadCounts(); };
AIManager.prototype.processEvent = function (eventId) {
  var event = this.events.get(eventId), modules, self = this, results = [];
  if (!event) return { success: false, reason: "event_not_found" };
  modules = ns.EventRoutes[event.type] || [];
  if (!modules.length) return { success: false, reason: "no_module_route_for_event" };
  modules.forEach(function (moduleName) {
    var claim = self.events.claim(eventId, moduleName);
    if (!claim.success) {
      results.push({ module: moduleName, status: "skipped", reason: claim.reason });
      return;
    }
    var request = ns.MessageFormat.createRequest({
      module: moduleName, countryId: event.countries[0] || null,
      eventId: eventId,
      priority: event.importance >= 90 ? "critical" : event.importance >= 70 ? "high" : "normal",
      payload: { action: "on_event", event: event }
    });
    var submitted = self.core.submit(request);
    if (submitted.status === "failure") {
      self.events.markModule(eventId, moduleName, "failed", submitted.reason);
      results.push({ module: moduleName, status: "failed", reason: submitted.reason });
      return;
    }
    self.eventRequests[request.requestId] = { eventId: eventId, module: moduleName };
    results.push({ module: moduleName, status: "queued", requestId: request.requestId });
  });
  return { success: true, event: this.events.get(eventId), results: results };
};
AIManager.prototype.updateDecisionStatus = function (decisionId, status, details) {
  return this.decisionHistory.updateStatus(decisionId, status, details);
};
AIManager.prototype.getCountryDecisionHistory = function (countryId) {
  return this.decisionHistory.listByCountry(countryId);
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
    var eventRequest = self.eventRequests[result.requestId];
    if (eventRequest) {
      self.events.markModule(eventRequest.eventId, eventRequest.module,
        result.status === "success" ? "complete" : "failed", result.reason || null);
      if (result.status !== "deferred") delete self.eventRequests[result.requestId];
    }
  });
  return results;
};
AIManager.prototype.getStatus = function () {
  return {
    mode: this.mode, queued: this.core.priority.size(),
    performance: {
      lastBatchMs: this.performance.lastBatchMs, processed: this.performance.processed,
      failed: this.performance.failed, deferred: this.performance.deferred
    }
  };
};
ns.AIManager = AIManager;
ns.manager = ns.manager || new AIManager();
}(typeof window !== "undefined" ? window : this));
