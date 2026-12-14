(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var HOURS_PER_YEAR = 365 * 24;
function num(value) {
  value = Number(value);
  return isFinite(value) ? value : 0;
}
function round(value) {
  return Math.round(value * 1000000) / 1000000;
}
function advance(manager, hours, gameTime) {
  hours = Number(hours);
  if (!isFinite(hours) || hours <= 0 || hours > 24 * 31) {
    return { success: false, reason: "invalid_time_step", processed: 0, skipped: 0 };
  }
  var ids = manager && typeof manager.listCountryIds === "function" ? manager.listCountryIds() : [];
  var processed = 0, skipped = 0, errors = [], totalRevenue = 0, totalExpenses = 0;
  var persistence = manager.persistence || null;
  var autoSaveWasEnabled = !!(persistence && persistence.autoSave);
  if (autoSaveWasEnabled) persistence.autoSave = false;
  try {
    ids.forEach(function (countryId) {
      var country = manager.getCountry(countryId);
      var economy = country && country.economy;
      var fiscal = economy && economy.fiscal;
      if (!economy || economy.dataStatus !== "available" || !fiscal ||
          !isFinite(Number(fiscal.annualRevenueUsdBillions)) ||
          !isFinite(Number(fiscal.annualExpenditureUsdBillions))) {
        skipped += 1;
        return;
      }
      var revenuePerYear = Math.max(0, num(fiscal.annualRevenueUsdBillions));
      var expensesPerYear = Math.max(0, num(fiscal.annualExpenditureUsdBillions));
      var ratio = hours / HOURS_PER_YEAR;
      var turnRevenue = revenuePerYear * ratio;
      var turnExpenses = expensesPerYear * ratio;
      var cashBefore = economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined
        ? 0 : Math.max(0, num(economy.treasuryCashBalance));
      var debtBefore = Math.max(0, num(economy.simulatedDebtBalance));
      var net = turnRevenue - turnExpenses;
      var cashAfter = cashBefore, debtAfter = debtBefore;
      if (net < 0) {
        var shortfall = -net;
        var cashUsed = Math.min(cashAfter, shortfall);
        cashAfter -= cashUsed;
        debtAfter += shortfall - cashUsed;
      } else {
        var debtPayment = Math.min(debtAfter, net);
        debtAfter -= debtPayment;
        cashAfter += net - debtPayment;
      }
      var result = manager.updateCountryDomain(countryId, "economy", {
        budget: round(cashAfter),
        treasuryCashBalance: round(cashAfter),
        simulatedDebtBalance: round(debtAfter),
        treasuryBaseline: economy.treasuryBaseline || "zero_balance_at_game_start",
        debtBaseline: economy.debtBaseline || "simulation_accumulated_since_game_start",
        lastTurnHours: hours,
        lastTurnIncome: round(turnRevenue),
        lastTurnExpenses: round(turnExpenses),
        lastTurnNet: round(net),
        lastTurnGameTime: gameTime || null,
        economyTurnCount: Math.max(0, Math.floor(num(economy.economyTurnCount))) + 1,
        cumulativeSimulatedRevenue: round(num(economy.cumulativeSimulatedRevenue) + turnRevenue),
        cumulativeSimulatedExpenses: round(num(economy.cumulativeSimulatedExpenses) + turnExpenses),
        updatedAt: Date.now()
      }, "economy");
      if (result && result.success) {
        processed += 1;
        totalRevenue += turnRevenue;
        totalExpenses += turnExpenses;
      } else {
        errors.push({ countryId: countryId, reason: result && result.reason || "economy_update_failed" });
      }
    });
  } finally {
    if (autoSaveWasEnabled) {
      persistence.autoSave = true;
      manager.saveAI();
    }
  }
  return {
    success: errors.length === 0,
    hours: hours,
    processed: processed,
    skipped: skipped,
    errors: errors,
    totalRevenue: round(totalRevenue),
    totalExpenses: round(totalExpenses),
    totalNet: round(totalRevenue - totalExpenses),
    note: "Opening treasury and debt are scenario baselines, not reported IMF balance-sheet values."
  };
}
ns.EconomySimulation = { advance: advance, hoursPerYear: HOURS_PER_YEAR };
}(typeof window !== "undefined" ? window : this));
