(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var criteriaNames = ["goalAlignment", "costEfficiency", "expectedBenefit", "risk", "ruleCompliance", "pastExperience"];
function clamp(value, min, max) {
  value = Number(value);
  if (!isFinite(value)) value = min;
  return Math.max(min, Math.min(max, value));
}
function normalizeWeights(weights) {
  var result = {}, i, key, value;
  weights = weights || {};
  for (i = 0; i < criteriaNames.length; i += 1) {
    key = criteriaNames[i];
    value = Number(weights[key]);
    result[key] = isFinite(value) && value > 0 ? value : 1;
  }
  return result;
}
function weightsFromProfile(profile) {
  profile = profile || {};
  var personality = profile.personality || {};
  var weights = {
    goalAlignment: 3,
    costEfficiency: 3,
    expectedBenefit: 3,
    risk: 3,
    ruleCompliance: 5,
    pastExperience: 2
  };
  weights.expectedBenefit += clamp(personality.economicPriority, 0, 100) / 50;
  weights.risk += clamp(personality.caution, 0, 100) / 40;
  weights.risk += (100 - clamp(personality.riskTolerance, 0, 100)) / 40;
  weights.goalAlignment += (profile.goals || []).some(function (goal) {
    return goal.status === "active" && goal.priority >= 70;
  }) ? 1 : 0;
  return normalizeWeights(weights);
}
function evaluate(candidates, weights, context) {
  candidates = candidates || [];
  weights = normalizeWeights(weights);
  context = context || {};
  var evaluated = [];
  candidates.forEach(function (candidate, index) {
    var criteria = candidate.criteria || {}, total = 0, weightTotal = 0;
    var reasons = [], key, score, weight;
    if (candidate.impossible === true || candidate.ruleCompliant === false) return;
    for (var i = 0; i < criteriaNames.length; i += 1) {
      key = criteriaNames[i];
      if (criteria[key] === undefined) continue;
      score = clamp(criteria[key], 0, 100);
      weight = weights[key];
      total += score * weight;
      weightTotal += weight;
      reasons.push({ criterion: key, score: score, weight: weight });
    }
    evaluated.push({
      candidate: candidate,
      score: weightTotal ? Math.round((total / weightTotal) * 100) / 100 : 0,
      reasons: reasons,
      originalIndex: index
    });
  });
  evaluated.sort(function (a, b) {
    return a.score === b.score ? a.originalIndex - b.originalIndex : b.score - a.score;
  });
  return evaluated;
}
function choose(candidates, profile, context) {
  var weights = weightsFromProfile(profile);
  var ranked = evaluate(candidates, weights, context);
  if (!ranked.length) {
    return { selected: null, status: "rejected", reason: "no_feasible_option", alternatives: [], weights: weights };
  }
  var best = ranked[0];
  return {
    selected: best.candidate,
    status: "evaluated",
    score: best.score,
    reason: best.candidate.reason || "highest_weighted_evaluation",
    criteria: best.reasons,
    alternatives: ranked.slice(1).map(function (item) {
      return { id: item.candidate.id || null, score: item.score };
    }),
    weights: weights
  };
}
ns.DecisionEngine = {
  criteria: criteriaNames.slice(0),
  evaluate: evaluate,
  weightsFromProfile: weightsFromProfile,
  choose: choose
};
}(typeof window !== "undefined" ? window : this));