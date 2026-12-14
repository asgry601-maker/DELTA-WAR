(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var modules = { core: true, diplomacy: true, economy: true, military: true };
var priorities = { critical: true, high: true, medium: true, normal: true };
function validate(request) {
  var errors = [];
  if (!request || typeof request !== "object") return { valid: false, errors: ["Request must be an object."] };
  if (!request.requestId || typeof request.requestId !== "string") errors.push("requestId is required.");
  if (!modules[request.module]) errors.push("Unknown module.");
  if (!request.target || typeof request.target !== "string") errors.push("target is required.");
  if (!request.countryId || typeof request.countryId !== "string") errors.push("countryId is required.");
  if (!priorities[request.priority]) errors.push("Invalid priority.");
  if (!request.payload || typeof request.payload !== "object" || Array.isArray(request.payload)) errors.push("payload must be an object.");
  if (request.createdAt !== undefined && (typeof request.createdAt !== "number" || request.createdAt < 0)) errors.push("createdAt must be a non-negative number.");
  return { valid: errors.length === 0, errors: errors };
}
ns.RequestValidator = { validate: validate };
}(typeof window !== "undefined" ? window : this));