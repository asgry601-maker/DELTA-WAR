(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var rank = { critical: 0, high: 1, medium: 2, normal: 3 };
function PriorityManager(options) {
  options = options || {};
  this.agingInterval = Math.max(60000, Number(options.agingInterval) || 3600000);
  this.queue = [];
  this.sequence = 0;
}
PriorityManager.prototype.enqueue = function (request) {
  this.sequence += 1;
  this.queue.push({ request: request, sequence: this.sequence, queuedAt: Date.now() });
  return this.queue.length;
};
PriorityManager.prototype._effectiveRank = function (item, now) {
  var base = rank[item.request.priority];
  if (base === undefined) base = rank.normal;
  if (base === 0) return 0;
  var waited = Math.max(0, now - item.queuedAt);
  var promotion = Math.floor(waited / this.agingInterval);
  return Math.max(1, base - promotion);
};
PriorityManager.prototype.takeBatch = function (limit) {
  var now = Date.now(), self = this;
  this.queue.sort(function (a, b) {
    var ar = self._effectiveRank(a, now), br = self._effectiveRank(b, now);
    return ar === br ? a.sequence - b.sequence : ar - br;
  });
  return this.queue.splice(0, Math.max(0, Number(limit) || 0)).map(function (item) { return item.request; });
};
PriorityManager.prototype.remove = function (requestId) {
  var before = this.queue.length;
  this.queue = this.queue.filter(function (item) { return item.request.requestId !== requestId; });
  return before !== this.queue.length;
};
PriorityManager.prototype.size = function () { return this.queue.length; };
ns.PriorityManager = PriorityManager;
}(typeof window !== "undefined" ? window : this));