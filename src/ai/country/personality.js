(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var traits = [
  "economicPriority", "militaryPriority", "diplomaticCooperation",
  "riskTolerance", "caution", "tensionReduction"
];
function normalize(values) {
  var result = {}, i, key, value;
  values = values || {};
  for (i = 0; i < traits.length; i += 1) {
    key = traits[i];
    value = values[key] === undefined ? 50 : Number(values[key]);
    if (!isFinite(value)) value = 50;
    result[key] = Math.max(0, Math.min(100, value));
  }
  return result;
}
function adjust(current, changes, maxStep) {
  var before = normalize(current), result = {}, i, key, delta, limit = Math.max(1, Number(maxStep) || 3);
  changes = changes || {};
  for (i = 0; i < traits.length; i += 1) {
    key = traits[i];
    delta = Number(changes[key]) || 0;
    delta = Math.max(-limit, Math.min(limit, delta));
    result[key] = Math.max(0, Math.min(100, before[key] + delta));
  }
  return result;
}
ns.Personality = {
  traits: traits.slice(0),
  create: normalize,
  adjustGradually: adjust
};
}(typeof window !== "undefined" ? window : this));