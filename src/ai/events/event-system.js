(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var routes = {
  economic_pact_signed: ["economy", "diplomacy"],
  diplomatic_proposal_received: ["diplomacy"],
  treaty_signed: ["diplomacy"],
  treaty_cancelled: ["diplomacy", "economy"],
  treaty_violated: ["diplomacy"],
  trade_agreement_signed: ["economy", "diplomacy"],
  war_declared: ["diplomacy", "military"],
  war_ended: ["diplomacy", "military", "economy"],
  economic_crisis: ["economy", "diplomacy"],
  relationship_changed: ["diplomacy"],
  budget_changed: ["economy"],
  military_readiness_changed: ["military"],
  country_created: ["economy", "diplomacy", "military"],
  country_removed: ["economy", "diplomacy", "military"]
};
var importanceLevels = { low: 20, normal: 40, high: 70, critical: 95 };
function clone(value) {
  return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));
}
function makeId() {
  return ns.MessageFormat.makeId("event");
}
function normalizeCountries(value) {
  var seen = {}, result = [];
  (Array.isArray(value) ? value : []).forEach(function (id) {
    if (id && !seen[String(id)]) {
      seen[String(id)] = true;
      result.push(String(id));
    }
  });
  return result;
}
function EventSystem(options) {
  options = options || {};
  this.events = {};
  this.order = [];
  this.processedBy = {};
  this.maxEvents = Math.max(100, Number(options.maxEvents) || 5000);
}
EventSystem.prototype.create = function (data) {
  data = data || {};
  var type = String(data.type || "");
  if (!type) return { success: false, reason: "event_type_required" };
  var id = data.eventId || makeId();
  if (this.events[id]) return { success: false, reason: "duplicate_event_id", event: clone(this.events[id]) };
  var event = {
    eventId: id,
    type: type,
    gameTime: data.gameTime || null,
    countries: normalizeCountries(data.countries),
    importance: importanceLevels[data.importance] || clampImportance(data.importance),
    source: data.source || "game",
    data: clone(data.data || {}),
    relatedEvents: normalizeCountries(data.relatedEvents),
    status: "new",
    createdAt: Date.now(),
    moduleStatus: {}
  };
  this.events[id] = event;
  this.order.push(id);
  this._trim();
  return { success: true, event: clone(event) };
};
function clampImportance(value) {
  var number = Number(value);
  return isFinite(number) ? Math.max(0, Math.min(100, number)) : importanceLevels.normal;
}
EventSystem.prototype.get = function (eventId) {
  return this.events[eventId] ? clone(this.events[eventId]) : null;
};
EventSystem.prototype.list = function (filters) {
  filters = filters || {};
  var self = this;
  return this.order.map(function (id) { return self.events[id]; }).filter(function (event) {
    if (!event) return false;
    if (filters.status && event.status !== filters.status) return false;
    if (filters.type && event.type !== filters.type) return false;
    if (filters.countryId && event.countries.indexOf(filters.countryId) < 0) return false;
    return true;
  }).map(clone);
};
EventSystem.prototype.markModule = function (eventId, moduleName, status, reason) {
  var event = this.events[eventId];
  if (!event) return { success: false, reason: "event_not_found" };
  if (["processing", "complete", "failed", "skipped"].indexOf(status) < 0) {
    return { success: false, reason: "invalid_module_status" };
  }
  event.moduleStatus[moduleName] = { status: status, reason: reason || null, updatedAt: Date.now() };
  this._refreshStatus(event);
  return { success: true, event: clone(event) };
};
EventSystem.prototype._refreshStatus = function (event) {
  var keys = Object.keys(event.moduleStatus), complete = keys.length > 0;
  var hasProcessing = false, hasFailure = false;
  keys.forEach(function (key) {
    var status = event.moduleStatus[key].status;
    if (status !== "complete" && status !== "skipped") complete = false;
    if (status === "processing") hasProcessing = true;
    if (status === "failed") hasFailure = true;
  });
  event.status = complete ? "complete" : hasProcessing ? "processing" : hasFailure ? "failed" : "new";
  event.updatedAt = Date.now();
};
EventSystem.prototype.claim = function (eventId, moduleName) {
  var event = this.events[eventId];
  if (!event) return { success: false, reason: "event_not_found" };
  var prior = event.moduleStatus[moduleName];
  if (prior && (prior.status === "complete" || prior.status === "processing" || prior.status === "skipped")) {
    return { success: false, reason: "already_claimed_or_processed" };
  }
  event.moduleStatus[moduleName] = { status: "processing", attempts: prior ? (prior.attempts || 0) + 1 : 1, updatedAt: Date.now() };
  this._refreshStatus(event);
  return { success: true, event: clone(event) };
};
EventSystem.prototype._trim = function () {
  while (this.order.length > this.maxEvents) {
    var id = this.order[0], event = this.events[id];
    if (event && event.status !== "complete") break;
    this.order.shift();
    delete this.events[id];
    delete this.processedBy[id];
  }
};
ns.EventSystem = EventSystem;
ns.EventRoutes = routes;
}(typeof window !== "undefined" ? window : this));
