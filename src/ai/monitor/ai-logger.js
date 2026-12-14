(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AILogger(options) {
  options = options || {};
  this.maxEntries = Math.max(50, Number(options.maxEntries) || 1000);
  this.entries = [];
  this.sequence = 0;
}
AILogger.prototype.log = function (level, code, message, context) {
  var allowed = ["debug", "info", "warning", "error"];
  context = context || {};
  if (allowed.indexOf(level) < 0) level = "info";
  this.sequence += 1;
  var entry = {
    logId: "ai-log-" + this.sequence,
    timestamp: Date.now(),
    level: level,
    code: String(code || "general"),
    message: String(message || ""),
    module: context.module || null,
    countryId: context.countryId || null,
    requestId: context.requestId || null,
    eventId: context.eventId || null
  };
  this.entries.push(entry);
  if (this.entries.length > this.maxEntries) this.entries.splice(0, this.entries.length - this.maxEntries);
  return entry;
};
AILogger.prototype.list = function (filters) {
  filters = filters || {};
  return this.entries.filter(function (entry) {
    if (filters.level && entry.level !== filters.level) return false;
    if (filters.module && entry.module !== filters.module) return false;
    if (filters.code && entry.code !== filters.code) return false;
    if (filters.countryId && entry.countryId !== filters.countryId) return false;
    if (filters.since && entry.timestamp < filters.since) return false;
    return true;
  }).slice(-(Math.max(1, Number(filters.limit) || 100)));
};
AILogger.prototype.clear = function () {
  var count = this.entries.length;
  this.entries = [];
  return { success: true, cleared: count };
};
ns.AILogger = AILogger;
}(typeof window !== "undefined" ? window : this));
