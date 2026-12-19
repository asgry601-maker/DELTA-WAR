(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AIManager(options) {
  options = options || {};
  this.core = new ns.AICore(options);
  this.countries = new ns.CountryRegistry(options.countryRegistry || {});
  this.decisionHistory = new ns.DecisionHistory(options.decisionHistory || {});
  this.relationships = new ns.DiplomacyAI.RelationshipRegistry();
  this.events = new ns.EventSystem(options.events || {});
  this.news = new ns.NewsEngine(options.news || {});
  this.eventRequests = {};
  this.logger = new ns.AILogger(options.logger || {});
  this.monitor = new ns.AIMonitor();
  this.persistence = { autoSave: options.autoSave !== false, key: options.saveKey || null };
  this.lastLoadResult = null;
  this.batchSize = Math.max(1, Number(options.batchSize) || 8);
  this.mode = options.mode || "balanced";
  this.performance = { lastBatchMs: 0, processed: 0, failed: 0, deferred: 0 };
  this.core.registerModule("economy", ns.EconomyAI.handleRequest);
  this.core.registerModule("diplomacy", ns.DiplomacyAI.handleRequest);
  this.core.registerModule("military", ns.MilitaryAI.handleRequest);
  if (options.autoLoad !== false) this.lastLoadResult = this.loadAI();
}
AIManager.prototype.registerCountry = function (countryData) {
  var country = this.countries.add(countryData);
  this.core.resources.setBalance(country.countryId, Math.max(0, Number(country.economy.budget) || 0));
  this.saveAI();
  return country;
};
AIManager.prototype.getCountry = function (countryId) { return this.countries.get(countryId); };
AIManager.prototype.syncMapCountries = function (mapCountries) {
  var self = this, added = 0, updated = 0, skipped = 0, errors = [];
  (Array.isArray(mapCountries) ? mapCountries : []).forEach(function (record) {
    if (!record || !record.countryId || !record.identity || !record.identity.iso3) {
      skipped += 1;
      return;
    }
    var existing = self.countries.get(record.countryId);
    if (existing) {
      var update = self.countries.updateDomain(record.countryId, "geography", record.geography || {}, "world");
      if (update.success) updated += 1;
      else errors.push({ countryId: record.countryId, reason: update.reason });
      return;
    }
    try {
      var country = self.countries.add(record);
      self.core.resources.setBalance(country.countryId, Math.max(0, Number(country.economy.budget) || 0));
      added += 1;
    } catch (error) {
      errors.push({ countryId: record.countryId, reason: error && error.message ? error.message : "country_registration_failed" });
    }
  });
  if (added || updated) {
    this.logger.log("info", "map_countries_synchronized", "Map country registry synchronized.", {
      module: "world"
    });
    this.saveAI();
  }
  return { success: errors.length === 0, added: added, updated: updated, skipped: skipped, total: this.countries.listIds().length, errors: errors };
};

AIManager.prototype.updateCountryDomain = function (countryId, domain, patch, actorModule) {
  var result = this.countries.updateDomain(countryId, domain, patch, actorModule);
  if (result.success && ns.CountryProfile && typeof ns.CountryProfile.touch === "function") {
    ns.CountryProfile.touch(this.countries.get(countryId), domain, actorModule || "system");
  }
  if (result.success && domain === "economy" && patch && patch.budget !== undefined) {
    this.core.resources.setBalance(countryId, Math.max(0, Number(patch.budget) || 0));
  }
  if (result.success) this.saveAI();
  return result;
};
AIManager.prototype.listCountryIds = function () { return this.countries.listIds(); };
AIManager.prototype.syncCountryEconomy = function (countryId, economyData) {
  return ns.EconomyDataSync.syncCountry(this, countryId, economyData);
};
AIManager.prototype.syncGameEconomy = function () {
  return ns.EconomyDataSync.syncGame(this, this.countries.listIds());
};
AIManager.prototype.getCountryEconomyStatus = function (countryId) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  var economy = country.economy || {};
  return {
    status: economy.dataStatus === "available" ? "available" : "unavailable",
    source: economy.source || null,
    updatedAt: economy.updatedAt || null,
    missingFields: ["budget", "income", "expenses", "investment"].filter(function (key) {
      return economy[key] === undefined || economy[key] === null || economy[key] === "" || !isFinite(Number(economy[key])) || Number(economy[key]) < 0;
    })
  };
};
AIManager.prototype.setRelationship = function (data) { var result = this.relationships.set(data); this.saveAI(); return result; };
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
  this.saveAI();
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
    this.saveAI();
  }
  return result;
};
AIManager.prototype.updateDecisionStatus = function (decisionId, status, details) {
  var result = this.decisionHistory.updateStatus(decisionId, status, details);
  if (result.success) this.saveAI();
  return result;
};
AIManager.prototype.getCountryDecisionHistory = function (countryId) {
  return this.decisionHistory.listByCountry(countryId);
};
AIManager.prototype.registerModule = function (name, handler) {
  this.core.registerModule(name, handler);
  this.logger.log("info", "module_registered", "AI module registered.", { module: name });
};
AIManager.prototype.log = function (level, code, message, context) {
  return this.logger.log(level, code, message, context);
};
AIManager.prototype.getLogs = function (filters) { return this.logger.list(filters); };
AIManager.prototype.clearLogs = function () { return this.logger.clear(); };
AIManager.prototype.getMonitorReport = function () { return this.monitor.getReport(this); };
AIManager.prototype.advanceEconomy = function (hours, gameTime) {
  if (!ns.EconomySimulation) return { success: false, reason: "economy_simulation_unavailable" };
  return ns.EconomySimulation.advance(this, hours, gameTime);
};
AIManager.prototype.executeCountryEconomicSpending = function (countryId, transaction) {
  if (!ns.EconomySimulation) return { success: false, reason: "economy_simulation_unavailable" };
  return ns.EconomySimulation.spend(this, countryId, transaction);
};
AIManager.prototype.analyzeCountryEconomy = function (countryId) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  if (country.economy.dataStatus !== "available") return { status: "deferred", reason: "economy_data_unavailable", dataStatus: this.getCountryEconomyStatus(countryId) };
  return { status: "success", report: ns.EconomyAI.analyze(country.economy) };
};
AIManager.prototype.planCountryBudget = function (countryId, policy) {
  var country = this.countries.get(countryId);
  if (!country) return { status: "failure", reason: "country_not_found" };
  if (country.economy.dataStatus !== "available") return { status: "deferred", reason: "economy_data_unavailable", dataStatus: this.getCountryEconomyStatus(countryId) };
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
    if (request.module === "economy" && request.payload.action !== "on_event" && country.economy.dataStatus !== "available") {
      return { request: request, response: ns.MessageFormat.createResponse(request, "deferred", null, "economy_data_unavailable") };
    }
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
  var response = this.core.submit(request);
  if (response.status === "success") {
    this.logger.log("info", "request_queued", "AI request added to processing queue.", {
      module: request.module, countryId: request.countryId, requestId: request.requestId, eventId: request.eventId
    });
    this.saveAI();
  } else {
    this.logger.log("error", "request_rejected", response.reason || "AI request rejected.", {
      module: request.module, countryId: request.countryId, requestId: request.requestId, eventId: request.eventId
    });
  }
  return { request: request, response: response };
};
AIManager.prototype.createEvent = function (data) {
  var result = this.events.create(data);
  if (result.success) { result.news = this.news.createFromEvent(result.event); this.saveAI(); }
  return result;
};
AIManager.prototype.getEvent = function (eventId) { return this.events.get(eventId); };
AIManager.prototype.listEvents = function (filters) { return this.events.list(filters); };
AIManager.prototype.getNews = function (newsId) { return this.news.get(newsId); };
AIManager.prototype.listNews = function (filters) { return this.news.list(filters); };
AIManager.prototype.getNewsForEvent = function (eventId) { return this.news.listForEvent(eventId); };
AIManager.prototype.markNewsRead = function (newsId) { var result = this.news.markRead(newsId); if (result.success) this.saveAI(); return result; };
AIManager.prototype.markAllNewsRead = function (category) { var result = this.news.markAllRead(category); if (result.success) this.saveAI(); return result; };
AIManager.prototype.getUnreadNewsCounts = function () { return this.news.getUnreadCounts(); };
AIManager.prototype.processEvent = function (eventId) {
  var event = this.events.get(eventId), modules, self = this, results = [];
  if (!event) { this.logger.log("warning", "event_not_found", "Cannot process an unknown event.", { eventId: eventId }); return { success: false, reason: "event_not_found" }; }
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
  this.logger.log("info", "event_dispatched", "Event notifications dispatched to eligible AI modules.", { eventId: eventId });
  this.saveAI();
  return { success: true, event: this.events.get(eventId), results: results };
};
AIManager.prototype.setMode = function (mode) {
  if (mode !== "light" && mode !== "balanced" && mode !== "fast") throw new Error("Unknown performance mode.");
  this.mode = mode;
  this.batchSize = mode === "light" ? 3 : mode === "fast" ? 16 : 8;
  this.saveAI();
};
AIManager.prototype.process = function (context) {
  var started = Date.now(), results = this.core.processBatch(this.batchSize, context || {}), self = this;
  this.performance.lastBatchMs = Date.now() - started;
  this.monitor.recordBatch(this.performance.lastBatchMs);
  results.forEach(function (result) {
    self.performance.processed += 1;
    self.monitor.recordResult({ module: result.module, countryId: result.countryId }, result);
    self.logger.log(result.status === "failure" ? "error" : result.status === "deferred" ? "warning" : "debug",
      "request_" + result.status, result.reason || "AI request processed.", {
        module: result.module, countryId: result.countryId, requestId: result.requestId, eventId: result.eventId
      });
    if (result.status === "failure") self.performance.failed += 1;
    if (result.status === "deferred") self.performance.deferred += 1;
    var eventRequest = self.eventRequests[result.requestId];
    if (eventRequest) {
      self.events.markModule(eventRequest.eventId, eventRequest.module,
        result.status === "success" ? "complete" : "failed", result.reason || null);
      if (result.status !== "deferred") delete self.eventRequests[result.requestId];
    }
  });
  this.saveAI();
  return results;
};
AIManager.prototype.saveAI = function () {
  if (!this.persistence || !this.persistence.autoSave) return { success: false, reason: "autosave_disabled" };
  return ns.AISave.save(this, { key: this.persistence.key || undefined });
};
AIManager.prototype.loadAI = function () {
  return ns.AILoad.load(this, { key: this.persistence && this.persistence.key || undefined });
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
