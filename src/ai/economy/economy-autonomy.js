(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var DAY_MS = 24 * 60 * 60 * 1000;
function round(value) { return Math.round(Number(value) * 1000000) / 1000000; }
function finite(value) { return isFinite(Number(value)); }
function runCycle(manager, gameTime) {
  if (!manager || !manager.listCountryIds || !ns.EconomyAI || !ns.EconomySimulation) {
    return { success: false, reason: "economy_ai_unavailable", processed: 0, skipped: 0, actions: [] };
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
      if (!country || economy.dataStatus !== "available" ||
          economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined ||
          !finite(fiscal.annualRevenueUsdBillions) || !finite(fiscal.annualExpenditureUsdBillions)) {
        skipped += 1;
        return;
      }
      var last = Date.parse(economy.aiLastRoutineAt || "");
      if (isFinite(last) && now - last < DAY_MS) return;

      var report = ns.EconomyAI.analyze(economy);
      var surplus = Math.max(0, Number(fiscal.annualRevenueUsdBillions) - Number(fiscal.annualExpenditureUsdBillions));
      var deficitPressure = report.isDeficit || report.netBalance < 0;
      var policy = deficitPressure
        ? { reserveRate: 40, investmentRate: 0 }
        : { reserveRate: 25, investmentRate: 15 };
      var plan = ns.EconomyAI.planBudget(economy, policy);
      var dailySurplus = surplus / 365;
      var proposedInvestment = deficitPressure ? 0 : Math.min(
        Math.max(0, report.availableForNewSpending) * 0.01,
        dailySurplus * 0.10
      );
      proposedInvestment = round(proposedInvestment);
      var transactionId = "ai-invest-" + countryId + "-" + new Date(now).toISOString().slice(0, 10);
      var spent = 0, spendResult = null, status = "executed";
      if (proposedInvestment >= 0.000001) {
        spendResult = ns.EconomySimulation.spend(manager, countryId, {
          transactionId: transactionId,
          category: "investment",
          amount: proposedInvestment,
          reason: "Daily autonomous AI budget allocation",
          gameTime: gameTime || new Date(now).toISOString()
        });
        if (spendResult.success) spent = spendResult.spent;
        else {
          status = "failed";
          errors.push({ countryId: countryId, reason: spendResult.reason });
        }
      }

      var current = manager.getCountry(countryId);
      var economyPatch = {
        aiLastRoutineAt: new Date(now).toISOString(),
        aiLastRoutineVersion: 1,
        aiEconomicStatus: deficitPressure ? "fiscal_consolidation" : "balanced_growth",
        aiBudgetPlan: {
          reserveRate: policy.reserveRate / 100,
          investmentRate: policy.investmentRate / 100,
          reserveTarget: round(plan.allocation.reserve),
          investmentAllocation: round(plan.allocation.investment),
          flexibleSpending: round(plan.allocation.flexibleSpending),
          proposedDailyInvestment: proposedInvestment,
          actualInvestment: spent,
          evaluatedAt: new Date(now).toISOString(),
          reason: deficitPressure ? "protect_reserves_during_deficit" : "invest_a_limited_share_of_daily_surplus"
        },
        lastAIInvestment: spent,
        updatedAt: Date.now()
      };
      var update = manager.updateCountryDomain(countryId, "economy", economyPatch, "economy");
      if (!update || !update.success) {
        status = "failed";
        errors.push({ countryId: countryId, reason: update && update.reason || "economy_plan_update_failed" });
      }

      var decision = manager.decisionHistory.create({
        countryId: countryId,
        module: "economy",
        type: "daily_budget_allocation",
        importance: 35,
        reason: economyPatch.aiBudgetPlan.reason,
        alternatives: [
          { id: "reserve_first", score: deficitPressure ? 100 : 75 },
          { id: "growth_investment", score: deficitPressure ? 0 : 85 }
        ],
        status: status,
        summary: spent > 0
          ? "AI invested " + spent + " billion from the daily fiscal surplus."
          : (deficitPressure ? "AI protected reserves and paused new investment." : "AI prepared a conservative budget allocation.")
      });
      if (decision.success && status === "executed") {
        manager.decisionHistory.updateStatus(decision.record.decisionId, "executed", {
          outcome: { actualInvestment: spent, treasuryAfter: current && current.economy ? current.economy.treasuryCashBalance : null }
        });
      }
      processed += 1;
      actions.push({
        countryId: countryId,
        status: status,
        investment: spent,
        reason: economyPatch.aiBudgetPlan.reason
      });
      if (manager.logger) manager.log(status === "failed" ? "warning" : "info",
        "economy_ai_cycle", "Autonomous economic budget routine completed.", {
          module: "economy", countryId: countryId, investment: spent, status: status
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
  if (!proto || proto.runEconomyCycle) return;
  proto.runEconomyCycle = function (gameTime) { return runCycle(this, gameTime); };
}
ns.EconomyAutonomy = { runCycle: runCycle, attach: attach };
attach();
}(typeof window !== "undefined" ? window : this));
