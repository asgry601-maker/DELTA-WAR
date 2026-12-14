(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function DependencyManager() { this.items = {}; }
DependencyManager.prototype.track = function (decisionId, dependencies) {
  if (!decisionId) throw new Error("decisionId is required.");
  this.items[decisionId] = {
    dependencies: (dependencies || []).slice(0),
    status: dependencies && dependencies.length ? "waiting_prerequisite" : "ready"
  };
  return this.getStatus(decisionId);
};
DependencyManager.prototype.update = function (dependencyId, status) {
  var key, item, i, dep;
  for (key in this.items) {
    if (!Object.prototype.hasOwnProperty.call(this.items, key)) continue;
    item = this.items[key];
    for (i = 0; i < item.dependencies.length; i += 1) {
      dep = item.dependencies[i];
      if (dep.id === dependencyId) dep.status = status;
    }
    this._refresh(item);
  }
};
DependencyManager.prototype._refresh = function (item) {
  var i, status;
  for (i = 0; i < item.dependencies.length; i += 1) {
    status = item.dependencies[i].status || "pending";
    if (status === "impossible" || status === "failed" || status === "cancelled") {
      item.status = "impossible";
      return item.status;
    }
    if (status !== "complete" && status !== "executed" && status !== "approved") {
      item.status = "waiting_prerequisite";
      return item.status;
    }
  }
  item.status = "ready";
  return item.status;
};
DependencyManager.prototype.getStatus = function (decisionId) {
  return this.items[decisionId] ? this.items[decisionId].status : "unknown";
};
DependencyManager.prototype.remove = function (decisionId) { delete this.items[decisionId]; };
ns.DependencyManager = DependencyManager;
}(typeof window !== "undefined" ? window : this));