(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AIMonitor() {
  this.startedAt = Date.now();
  this.batches = 0;
  this.lastUpdatedAt = this.startedAt;
  this.modules = {};
  this.countries = {};
  this.errors = 0;
  this.deferred = 0;
  this.successful = 0;
  this.totalProcessed = 0;
}
AIMonitor.prototype.recordResult = function (request, response) {
  request = request || {};
  response = response || {};
  var moduleName = request.module || "unknown";
  var countryId = request.countryId || "unassigned";
  var moduleStats = this.modules[moduleName] || (this.modules[moduleName] = { processed: 0, success: 0, failed: 0, deferred: 0 });
  var countryStats = this.countries[countryId] || (this.countries[countryId] = { processed: 0, failed: 0 });
  moduleStats.processed += 1;
  countryStats.processed += 1;
  this.totalProcessed += 1;
  if (response.status === "success") { moduleStats.success += 1; this.successful += 1; }
  else if (response.status === "deferred") { moduleStats.deferred += 1; this.deferred += 1; }
  else { moduleStats.failed += 1; countryStats.failed += 1; this.errors += 1; }
  this.lastUpdatedAt = Date.now();
};
AIMonitor.prototype.recordBatch = function (durationMs) {
  this.batches += 1;
  this.lastBatchMs = Math.max(0, Number(durationMs) || 0);
  this.lastUpdatedAt = Date.now();
};
AIMonitor.prototype.getReport = function (manager) {
  var status = manager && manager.getStatus ? manager.getStatus() : {};
  var events = manager && manager.events ? manager.events.list({}) : [];
  var eventCounts = { new: 0, processing: 0, complete: 0, failed: 0 };
  events.forEach(function (event) {
    if (eventCounts[event.status] !== undefined) eventCounts[event.status] += 1;
  });
  return {
    startedAt: this.startedAt,
    lastUpdatedAt: this.lastUpdatedAt,
    mode: status.mode || null,
    queueSize: status.queued || 0,
    lastBatchMs: this.lastBatchMs || 0,
    batches: this.batches,
    totalProcessed: this.totalProcessed,
    successful: this.successful,
    failed: this.errors,
    deferred: this.deferred,
    modules: JSON.parse(JSON.stringify(this.modules)),
    countries: JSON.parse(JSON.stringify(this.countries)),
    events: eventCounts
  };
};
ns.AIMonitor = AIMonitor;
}(typeof window !== "undefined" ? window : this));
