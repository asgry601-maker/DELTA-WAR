(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var statuses = {
  pending_review: true, approved: true, waiting_prerequisite: true,
  waiting_execution: true, executed: true, rejected: true,
  cancelled: true, failed: true
};
function DecisionHistory(options) {
  options = options || {};
  this.records = {};
  this.order = [];
  this.maxRoutine = Math.max(100, Number(options.maxRoutine) || 2000);
}
DecisionHistory.prototype.create = function (data) {
  data = data || {};
  var id = data.decisionId || ns.MessageFormat.makeId("decision");
  if (this.records[id]) return { success: false, reason: "duplicate_decision_id" };
  var record = {
    decisionId: id,
    countryId: data.countryId || null,
    module: data.module || "core",
    type: data.type || "general",
    importance: Math.max(0, Math.min(100, Number(data.importance) || 0)),
    createdAt: data.createdAt || Date.now(),
    reason: data.reason || "",
    alternatives: data.alternatives || [],
    resourceCost: data.resourceCost || null,
    dependencies: data.dependencies || [],
    status: statuses[data.status] ? data.status : "pending_review",
    versions: [{ version: 1, createdAt: Date.now(), summary: data.summary || data.reason || "" }],
    outcome: null
  };
  this.records[id] = record;
  this.order.push(id);
  this._trim();
  return { success: true, record: ns.CountryProfile.clone(record) };
};
DecisionHistory.prototype.updateStatus = function (decisionId, status, details) {
  var record = this.records[decisionId];
  if (!record) return { success: false, reason: "decision_not_found" };
  if (!statuses[status]) return { success: false, reason: "invalid_status" };
  record.status = status;
  record.updatedAt = Date.now();
  if (details && details.outcome !== undefined) record.outcome = details.outcome;
  if (details && details.reason !== undefined) record.reason = details.reason;
  return { success: true, record: ns.CountryProfile.clone(record) };
};
DecisionHistory.prototype.addVersion = function (decisionId, summary, changes) {
  var record = this.records[decisionId];
  if (!record) return { success: false, reason: "decision_not_found" };
  var version = record.versions.length + 1;
  record.versions.push({
    version: version,
    createdAt: Date.now(),
    summary: summary || "",
    changes: changes || null
  });
  record.status = "pending_review";
  record.updatedAt = Date.now();
  return { success: true, version: version };
};
DecisionHistory.prototype.get = function (decisionId) {
  return this.records[decisionId] ? ns.CountryProfile.clone(this.records[decisionId]) : null;
};
DecisionHistory.prototype.listByCountry = function (countryId) {
  var self = this;
  return this.order.map(function (id) { return self.records[id]; }).filter(function (record) {
    return record && record.countryId === countryId;
  }).map(function (record) { return ns.CountryProfile.clone(record); });
};
DecisionHistory.prototype._trim = function () {
  var routine = [], i, record, id;
  for (i = 0; i < this.order.length; i += 1) {
    id = this.order[i];
    record = this.records[id];
    if (record && record.importance < 50 && (record.status === "executed" || record.status === "rejected" || record.status === "cancelled" || record.status === "failed")) routine.push(id);
  }
  while (routine.length > this.maxRoutine) {
    id = routine.shift();
    delete this.records[id];
    var index = this.order.indexOf(id);
    if (index >= 0) this.order.splice(index, 1);
  }
};
ns.DecisionHistory = DecisionHistory;
}(typeof window !== "undefined" ? window : this));