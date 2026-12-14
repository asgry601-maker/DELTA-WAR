(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function AICore(options) {
  options = options || {};
  this.validator = options.validator || ns.RequestValidator;
  this.priority = options.priorityManager || new ns.PriorityManager(options.priority);
  this.dependencies = options.dependencyManager || new ns.DependencyManager();
  this.resources = options.resourceManager || new ns.ResourceManager();
  this.handlers = {};
  this.seen = {};
  this.maxSeen = Number(options.maxSeen) || 5000;
}
AICore.prototype.registerModule = function (name, handler) {
  if (!name || typeof handler !== "function") throw new Error("A module name and handler are required.");
  this.handlers[name] = handler;
};
AICore.prototype.submit = function (request) {
  var validation = this.validator.validate(request);
  if (!validation.valid) return ns.MessageFormat.createResponse(request, "failure", null, validation.errors.join(" "));
  if (this.seen[request.requestId]) return ns.MessageFormat.createResponse(request, "failure", null, "duplicate_request");
  this.seen[request.requestId] = true;
  if (Object.keys(this.seen).length > this.maxSeen) this.seen = {};
  this.priority.enqueue(request);
  return ns.MessageFormat.createResponse(request, "success", { queued: true }, null);
};
AICore.prototype.processBatch = function (limit, context) {
  var requests = this.priority.takeBatch(limit), results = [], self = this;
  requests.forEach(function (request) {
    var dependencyStatus = request.payload && request.payload.decisionId ? self.dependencies.getStatus(request.payload.decisionId) : "ready";
    if (dependencyStatus === "waiting_prerequisite") {
      self.priority.enqueue(request);
      results.push(ns.MessageFormat.createResponse(request, "deferred", null, "waiting_prerequisite"));
      return;
    }
    if (dependencyStatus === "impossible") {
      results.push(ns.MessageFormat.createResponse(request, "failure", null, "impossible_dependency"));
      return;
    }
    var handler = self.handlers[request.module];
    if (!handler) {
      results.push(ns.MessageFormat.createResponse(request, "deferred", null, "module_not_registered"));
      self.priority.enqueue(request);
      return;
    }
    try {
      results.push(ns.MessageFormat.createResponse(request, "success", handler(request, context || {}), null));
    } catch (error) {
      results.push(ns.MessageFormat.createResponse(request, "failure", null, error && error.message ? error.message : "module_error"));
    }
  });
  return results;
};
ns.AICore = AICore;
}(typeof window !== "undefined" ? window : this));