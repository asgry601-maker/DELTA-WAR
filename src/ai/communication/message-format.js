(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var sequence = 0;
function makeId(prefix) {
  sequence += 1;
  return (prefix || "req") + "-" + Date.now().toString(36) + "-" + sequence.toString(36);
}
function createRequest(data) {
  data = data || {};
  return {
    requestId: data.requestId || makeId("req"),
    module: data.module || "core",
    target: data.target || "decision",
    countryId: data.countryId || null,
    eventId: data.eventId || null,
    correlationId: data.correlationId || null,
    priority: data.priority || "normal",
    createdAt: data.createdAt || Date.now(),
    payload: data.payload || {}
  };
}
function createResponse(request, status, result, reason) {
  return {
    requestId: request && request.requestId ? request.requestId : null,
    module: request && request.module ? request.module : null,
    countryId: request && request.countryId ? request.countryId : null,
    eventId: request && request.eventId ? request.eventId : null,
    status: status || "failure",
    result: result === undefined ? null : result,
    reason: reason || null,
    completedAt: Date.now()
  };
}
ns.MessageFormat = {
  createRequest: createRequest,
  createResponse: createResponse,
  makeId: makeId
};
}(typeof window !== "undefined" ? window : this));