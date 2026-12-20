(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var TYPES = { economy: true, military: true, technology: true };
function clamp(value, min, max) { value = Number(value); return isFinite(value) ? Math.max(min, Math.min(max, value)) : min; }
function dayKey(gameTime) {
  var time = Date.parse(gameTime || "");
  if (!isFinite(time)) time = Date.now();
  return new Date(time).toISOString().slice(0, 10);
}
function reportData(country, type) {
  var economy = country.economy || {}, fiscal = economy.fiscal || economy.initialEconomy || {};
  var military = country.military || {}, intelligence = country.intelligence || {};
  if (type === "economy") return {
    gdpUsdBillions: fiscal.gdpUsdBillions || economy.gdpUsdBillions || null,
    annualRevenueUsdBillions: fiscal.annualRevenueUsdBillions || null,
    annualExpenditureUsdBillions: fiscal.annualExpenditureUsdBillions || null,
    annualBalanceUsdBillions: fiscal.annualBalanceUsdBillions || null,
    treasuryCashBalance: economy.treasuryCashBalance === undefined ? null : economy.treasuryCashBalance,
    simulatedDebtBalance: economy.simulatedDebtBalance === undefined ? null : economy.simulatedDebtBalance
  };
  if (type === "military") return {
    strength: Number(military.strength) || 0,
    readiness: Number(military.readiness) || 0,
    equipmentCondition: Number(military.equipmentCondition) || 0,
    training: Number(military.training) || 0,
    logisticsCapacity: Number(military.logisticsCapacity) || 0
  };
  return {
    technology: Number(military.technology) || 0,
    researchLevel: Number(military.technology) || 0,
    knownInfrastructure: (country.infrastructure && country.infrastructure.level) || 0,
    reportVersion: 1
  };
}
function gather(manager, sourceId, targetId, type, gameTime) {
  if (!manager || !manager.getCountry || !manager.updateCountryDomain) return { success: false, reason: "manager_unavailable" };
  if (!TYPES[type]) return { success: false, reason: "unsupported_information_type" };
  if (!sourceId || !targetId || sourceId === targetId) return { success: false, reason: "distinct_target_required" };
  var source = manager.getCountry(sourceId), target = manager.getCountry(targetId);
  if (!source || !target) return { success: false, reason: "country_not_found" };
  var sourceIntel = source.intelligence || {}, targetIntel = target.intelligence || {};
  var today = dayKey(gameTime), usage = sourceIntel.dailyOperations || {};
  var count = usage.day === today ? Number(usage.count) || 0 : 0;
  var usedTargets = usage.day === today && Array.isArray(usage.targets) ? usage.targets.slice() : [];
  if (usedTargets.indexOf(targetId) !== -1) return { success: false, reason: "target_already_selected_today", remaining: Math.max(0, 2 - count) };
  if (count >= 2) return { success: false, reason: "daily_operation_limit_reached", remaining: 0 };
  var spyLevel = clamp(sourceIntel.spyNetwork, 0, 100);
  if (sourceIntel.spyNetwork === undefined) spyLevel = 50;
  var defenseLevel = clamp(targetIntel.counterintelligence, 0, 100);
  if (targetIntel.counterintelligence === undefined) defenseLevel = 30;
  var chance = clamp(55 + (spyLevel - 50) * 0.45 - (defenseLevel - 30) * 0.35, 5, 95);
  var seed = String(sourceId) + "|" + String(targetId) + "|" + type + "|" + today + "|" + count;
  var hash = 0;
  for (var i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  var roll = hash % 100;
  var success = roll < chance;
  var report = {
    reportId: "intel-" + today.replace(/-/g, "") + "-" + count + "-" + String(hash),
    sourceCountryId: sourceId, targetCountryId: targetId,
    targetCountryName: target.identity && target.identity.name || targetId,
    type: type, success: success, chance: Math.round(chance),
    gameTime: gameTime || new Date().toISOString(), createdAt: Date.now(),
    data: success ? reportData(target, type) : null,
    summary: success ? type.toUpperCase() + " intelligence report acquired." : "Intelligence operation did not obtain the requested report."
  };
  var reports = (sourceIntel.reports || []).slice();
  reports.unshift(report);
  if (reports.length > 100) reports = reports.slice(0, 100);
  var known = sourceIntel.knownInformation || {};
  known[targetId] = known[targetId] || {};
  if (success) known[targetId][type] = { data: report.data, acquiredAt: report.gameTime, reportId: report.reportId };
  var update = manager.updateCountryDomain(sourceId, "intelligence", {
    reports: reports,
    knownInformation: known,
    dailyOperations: { day: today, count: count + 1, targets: usedTargets.concat([targetId]) },
    lastOperationAt: report.gameTime
  }, "intelligence");
  if (!update || !update.success) return { success: false, reason: update && update.reason || "intelligence_state_update_failed" };
  if (manager.log) manager.log(success ? "info" : "warning", "intelligence_operation", report.summary, {
    module: "intelligence", countryId: sourceId, targetCountryId: targetId, informationType: type, chance: report.chance
  });
  if (manager.saveAI) manager.saveAI();
  return { success: true, report: report, remaining: Math.max(0, 1 - count) };
}
function upgrade(manager, countryId, field) {
  if (!manager || !manager.getCountry || !manager.updateCountryDomain) return { success: false, reason: "manager_unavailable" };
  if (field !== "spyNetwork" && field !== "counterintelligence") return { success: false, reason: "invalid_upgrade" };
  var country = manager.getCountry(countryId);
  if (!country) return { success: false, reason: "country_not_found" };
  var intelligence = country.intelligence || {};
  var current = intelligence[field] === undefined ? (field === "spyNetwork" ? 50 : 30) : clamp(intelligence[field], 0, 100);
  if (current >= 100) return { success: false, reason: "already_at_maximum", level: current };
  var next = Math.min(100, current + 3);
  var patch = {}; patch[field] = next; patch.updatedAt = Date.now();
  var result = manager.updateCountryDomain(countryId, "intelligence", patch, "intelligence");
  if (!result || !result.success) return { success: false, reason: result && result.reason || "upgrade_failed" };
  if (manager.saveAI) manager.saveAI();
  return { success: true, field: field, previous: current, level: next, increase: next - current };
}
function attach() {
  var proto = ns.AIManager && ns.AIManager.prototype;
  if (!proto) return;
  if (!proto.gatherIntelligence) proto.gatherIntelligence = function (sourceId, targetId, type, gameTime) { return gather(this, sourceId, targetId, type, gameTime); };
  if (!proto.upgradeIntelligence) proto.upgradeIntelligence = function (countryId, field) { return upgrade(this, countryId, field); };
}
ns.IntelligenceSimulation = { gather: gather, upgrade: upgrade, reportData: reportData, attach: attach };
attach();
}(typeof window !== "undefined" ? window : this));
