(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function num(value, fallback) {
  value = Number(value);
  return isFinite(value) ? value : (fallback || 0);
}
function clamp(value, min, max, fallback) {
  return Math.max(min, Math.min(max, num(value, fallback === undefined ? min : fallback)));
}
function round(value) { return Math.round(value * 100) / 100; }
function analyze(military) {
  military = military || {};
  var strength = clamp(military.strength, 0, 100, 0);
  var readiness = clamp(military.readiness, 0, 100, 50);
  var equipmentCondition = clamp(military.equipmentCondition, 0, 100, 70);
  var training = clamp(military.training, 0, 100, 50);
  var logisticsCapacity = clamp(military.logisticsCapacity, 0, 100, 50);
  var technology = clamp(military.technology, 0, 100, 0);
  var capacity = round(readiness * 0.30 + equipmentCondition * 0.25 +
    training * 0.20 + logisticsCapacity * 0.15 + technology * 0.10);
  var gaps = [];
  if (readiness < 50) gaps.push("readiness");
  if (equipmentCondition < 50) gaps.push("equipment_maintenance");
  if (training < 50) gaps.push("training");
  if (logisticsCapacity < 50) gaps.push("support_capacity");
  if (technology < 50) gaps.push("technology_development");
  return {
    strength: strength, readiness: readiness,
    equipmentCondition: equipmentCondition, training: training,
    logisticsCapacity: logisticsCapacity, technology: technology,
    overallCapacity: capacity,
    status: capacity >= 75 ? "strong" : capacity >= 50 ? "adequate" : "needs_attention",
    improvementAreas: gaps
  };
}
function planBudget(economy, military, policy) {
  economy = economy || {};
  policy = policy || {};
  var report = analyze(military);
  var budget = Math.max(0, num(economy.budget));
  var income = Math.max(0, num(economy.income));
  var expenses = Math.max(0, num(economy.expenses));
  var investment = Math.max(0, num(economy.investment));
  var available = Math.max(0, budget + income - expenses - investment);
  var reserveRate = clamp(policy.reserveRate, 0, 80, 15) / 100;
  var requestedShare = clamp(policy.militaryShare, 0, 60, 20) / 100;
  var pressure = budget <= 0 ? 100 : clamp((expenses + investment - income) / budget * 100, 0, 100, 0);
  var share = pressure >= 60 ? Math.min(requestedShare, 0.12) :
    report.overallCapacity < 45 ? Math.min(0.35, requestedShare + 0.08) : requestedShare;
  var reserve = round(available * reserveRate);
  var militaryAllocation = round(Math.max(0, available - reserve) * share);
  var maintenance = round(militaryAllocation * 0.35);
  var readiness = round(militaryAllocation * 0.25);
  var training = round(militaryAllocation * 0.20);
  var development = round(militaryAllocation * 0.20);
  return {
    report: report,
    availableBudget: round(available),
    allocation: {
      reserve: reserve, militaryTotal: militaryAllocation,
      maintenance: maintenance, readiness: readiness,
      training: training, capabilityDevelopment: development
    },
    militaryShare: round(share * 100),
    reason: pressure >= 60 ? "protect_economic_stability" :
      report.overallCapacity < 45 ? "address_major_capacity_gaps" : "maintain_balanced_defense_capacity"
  };
}
function evaluateProposal(economy, military, proposal) {
  economy = economy || {};
  military = military || {};
  proposal = proposal || {};
  var report = analyze(military);
  var cost = Math.max(0, num(proposal.cost));
  var benefit = clamp(proposal.expectedBenefit, 0, 100, 50);
  var risk = clamp(proposal.risk, 0, 100, 25);
  var priority = clamp(proposal.priority, 0, 100, 50);
  var budget = Math.max(0, num(economy.budget) + num(economy.income) -
    num(economy.expenses) - num(economy.investment));
  var feasible = cost <= budget && proposal.ruleCompliant !== false;
  var gapAlignment = proposal.improvesArea && report.improvementAreas.indexOf(proposal.improvesArea) >= 0 ? 12 : 0;
  var score = round(benefit * 0.35 + priority * 0.25 + (100 - risk) * 0.15 +
    clamp(budget / Math.max(1, cost) * 50, 0, 100, 0) * 0.15 +
    report.overallCapacity * 0.10 + gapAlignment);
  return {
    id: proposal.id || null, feasible: feasible,
    score: feasible ? score : 0, cost: round(cost),
    availableBudget: round(budget), reason: !feasible ?
      (cost > budget ? "insufficient_available_budget" : "rule_violation") :
      "abstract_defense_capacity_evaluation"
  };
}
function handleRequest(request) {
  var payload = request && request.payload || {};
  if (payload.action === "on_event") {
    var event = payload.event || {};
    return { action: "on_event", received: true, module: "military", eventId: event.eventId || request.eventId || null, eventType: event.type || "unknown" };
  }
  var military = payload.military || {};
  var economy = payload.economy || {};
  if (payload.action === "analyze") return { action: "analyze", report: analyze(military) };
  if (payload.action === "plan_budget") return { action: "plan_budget", plan: planBudget(economy, military, payload.policy) };
  if (payload.action === "evaluate_proposal") {
    return { action: "evaluate_proposal", evaluation: evaluateProposal(economy, military, payload.proposal) };
  }
  throw new Error("unsupported_military_action");
}
ns.MilitaryAI = {
  analyze: analyze, planBudget: planBudget,
  evaluateProposal: evaluateProposal, handleRequest: handleRequest
};
}(typeof window !== "undefined" ? window : this));
