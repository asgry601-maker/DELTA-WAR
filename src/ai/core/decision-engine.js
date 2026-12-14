(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function clamp(value) { return Math.max(0, Math.min(100, Number(value) || 0)); }
function evaluate(candidates, weights) {
  candidates = candidates || [];
  weights = weights || {};
  var evaluated = [];
  candidates.forEach(function (candidate, index) {
    var criteria = candidate.criteria || {}, total = 0, weightTotal = 0, key, weight;
    if (candidate.impossible === true) return;
    for (key in criteria) {
      if (!Object.prototype.hasOwnProperty.call(criteria, key)) continue;
      weight = Number(weights[key]);
      if (!isFinite(weight) || weight <= 0) continue;
      total += clamp(criteria[key]) * weight;
      weightTotal += weight;
    }
    evaluated.push({
      candidate: candidate,
      score: weightTotal ? total / weightTotal : 0,
      originalIndex: index
    });
  });
  evaluated.sort(function (a, b) {
    return a.score === b.score ? a.originalIndex - b.originalIndex : b.score - a.score;
  });
  return evaluated;
}
ns.DecisionEngine = { evaluate: evaluate };
}(typeof window !== "undefined" ? window : this));