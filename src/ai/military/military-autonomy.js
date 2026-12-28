(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var DAY_MS = 24 * 60 * 60 * 1000;
function round(value) { return Math.round(Number(value) * 1000000) / 1000000; }
function finite(value) { return isFinite(Number(value)); }
function clamp(value) { return Math.max(0, Math.min(100, Number(value) || 0)); }
function runCycle(manager, gameTime) {
  if (!manager || !manager.listCountryIds || !ns.MilitaryAI || !ns.EconomySimulation) {
    return { success: false, reason: "military_ai_unavailable", processed: 0, skipped: 0, actions: [] };
  }
  var now = Date.parse(gameTime || "");
  if (!isFinite(now)) now = Date.now();
  var ids = manager.listCountryIds(), processed = 0, skipped = 0, actions = [], errors = [];
  var persistence = manager.persistence || null;
  var autoSaveWasEnabled = !!(persistence && persistence.autoSave);
  if (autoSaveWasEnabled) persistence.autoSave = false;
  try {
    ids.forEach(function (countryId) {
      if (countryId === manager.playerCountryId) return;
      var country = manager.getCountry(countryId);
      var economy = country && country.economy || {};
      var fiscal = economy.fiscal || {};
      var military = country && country.military || {};
      if (!country || economy.dataStatus !== "available" ||
          economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined ||
          !finite(fiscal.annualRevenueUsdBillions) || !finite(fiscal.annualExpenditureUsdBillions)) {
        skipped += 1;
        return;
      }
      var last = Date.parse(military.aiLastRoutineAt || "");
      if (isFinite(last) && now - last < DAY_MS) return;

      var report = ns.MilitaryAI.analyze(military);
      var annualSurplus = Number(fiscal.annualRevenueUsdBillions) - Number(fiscal.annualExpenditureUsdBillions);
      var deficitPressure = annualSurplus <= 0 || report.status === "needs_attention" && Number(economy.treasuryCashBalance) <= 0;
      var plan = ns.MilitaryAI.planBudget(economy, military, {
        reserveRate: 25,
        militaryShare: report.overallCapacity < 50 ? 24 : 18
      });
      var cashBefore = Math.max(0, Number(economy.treasuryCashBalance) || 0);
      var dailySurplus = Math.max(0, annualSurplus) / 365;
      var proposedSpending = deficitPressure ? 0 : round(Math.min(cashBefore * 0.005, dailySurplus * 0.05));
      var spent = 0, spendResult = null, status = "executed";
      if (proposedSpending >= 0.000001) {
        spendResult = ns.EconomySimulation.spend(manager, countryId, {
          transactionId: "ai-defense-" + countryId + "-" + new Date(now).toISOString().slice(0, 10),
          category: "defense",
          amount: proposedSpending,
          reason: "Daily autonomous defense readiness and capability maintenance",
          gameTime: gameTime || new Date(now).toISOString()
        });
        if (spendResult.success) spent = spendResult.spent;
        else {
          status = "failed";
          errors.push({ countryId: countryId, reason: spendResult.reason });
        }
      }

      var current = manager.getCountry(countryId);
      var currentMilitary = current && current.military || military;
      var progress = spent > 0 ? Math.max(2, Math.min(4, spent / Math.max(cashBefore, 1) * 400)) : 0;
      var allocation = plan.allocation || {};
      var improvementFields = [
        { key: "technology", label: "technology_development" },
        { key: "readiness", label: "readiness_improvement" },
        { key: "equipmentCondition", label: "equipment_maintenance" },
        { key: "training", label: "training_improvement" },
        { key: "logisticsCapacity", label: "logistics_improvement" }
      ];
      var improvementTarget = null, weakestValue = 101;
      improvementFields.forEach(function (field) {
        var value = clamp(currentMilitary[field.key]);
        if (value < weakestValue && value < 100) { weakestValue = value; improvementTarget = field; }
      });
      var militaryPatch = {
        aiImprovementTarget: improvementTarget ? improvementTarget.label : "capacity_maintained",
        aiLastRoutineAt: new Date(now).toISOString(),
        aiLastRoutineVersion: 1,
        aiMilitaryStatus: deficitPressure ? "fiscal_hold" : (spent > 0 && improvementTarget ? improvementTarget.label : "capacity_maintenance"),
        aiMilitaryBudgetPlan: {
          reserveRate: 0.25,
          requestedMilitaryShare: plan.militaryShare,
          plannedMaintenance: round(allocation.maintenance || 0),
          plannedReadiness: round(allocation.readiness || 0),
          plannedTraining: round(allocation.training || 0),
          plannedCapabilityDevelopment: round(allocation.capabilityDevelopment || 0),
          proposedDailySpending: proposedSpending,
          actualSpending: spent,
          evaluatedAt: new Date(now).toISOString(),
          reason: deficitPressure ? "preserve_treasury_during_fiscal_pressure" : plan.reason
        },
        lastAIMilitarySpending: spent,
        updatedAt: Date.now()
      };
      if (spent > 0 && improvementTarget) {
        militaryPatch[improvementTarget.key] = round(clamp(currentMilitary[improvementTarget.key]) + progress * 0.20);
      }
      var update = manager.updateCountryDomain(countryId, "military", militaryPatch, "military");
      if (!update || !update.success) {
        status = "failed";
        errors.push({ countryId: countryId, reason: update && update.reason || "military_state_update_failed" });
      }

      var decision = manager.decisionHistory.create({
        countryId: countryId,
        module: "military",
        type: "daily_defense_budget_allocation",
        importance: 40,
        reason: militaryPatch.aiMilitaryBudgetPlan.reason,
        alternatives: [
          { id: "fiscal_hold", score: deficitPressure ? 100 : 30 },
          { id: "readiness_maintenance", score: deficitPressure ? 0 : 75 },
          { id: "capability_improvement", score: deficitPressure ? 0 : 65 }
        ],
        status: status,
        summary: spent > 0
          ? "AI funded a targeted " + (improvementTarget ? improvementTarget.label.replace(/_/g, " ") : "defense") + " improvement in the national military profile."
          : (deficitPressure ? "AI paused additional defense spending to protect the treasury." : "AI reviewed defense capacity and kept spending within its daily limit.")
      });
      if (decision.success && status === "executed") {
        manager.decisionHistory.updateStatus(decision.record.decisionId, "executed", {
          outcome: {
            actualSpending: spent,
            treasuryAfter: current && current.economy ? current.economy.treasuryCashBalance : null,
            militaryAfter: manager.getCountry(countryId).military
          }
        });
      }
      processed += 1;
      actions.push({
        countryId: countryId,
        status: status,
        spending: spent,
        readinessBefore: report.overallCapacity,
        readinessAfter: ns.MilitaryAI.analyze(manager.getCountry(countryId).military).overallCapacity,
        improvementTarget: improvementTarget ? improvementTarget.label : null,
        reason: militaryPatch.aiMilitaryBudgetPlan.reason
      });
      if (manager.logger) manager.log(status === "failed" ? "warning" : "info",
        "military_ai_cycle", "Autonomous military capacity routine completed.", {
          module: "military", countryId: countryId, spending: spent, status: status
        });
    });
  } finally {
    if (autoSaveWasEnabled) {
      persistence.autoSave = true;
      manager.saveAI();
    }
  }
  return {
    success: errors.length === 0,
    processed: processed,
    skipped: skipped,
    actions: actions,
    errors: errors,
    gameTime: gameTime || new Date(now).toISOString()
  };
}
function attach() {
  var proto = ns.AIManager && ns.AIManager.prototype;
  if (!proto || proto.runMilitaryCycle) return;
  proto.runMilitaryCycle = function (gameTime) { return runCycle(this, gameTime); };
}
ns.MilitaryAutonomy = { runCycle: runCycle, attach: attach };
attach();
}(typeof window !== "undefined" ? window : this));
