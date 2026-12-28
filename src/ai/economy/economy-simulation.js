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
      var baseTurnExpenses = expensesPerYear * ratio;
      var expenseMultiplier = Math.max(1, Math.min(1.10, num(economy.wartimeExpenseMultiplier) || 1));
      var turnExpenses = baseTurnExpenses * expenseMultiplier;
      var cashBefore = economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined
        ? 0 : Math.max(0, num(economy.treasuryCashBalance));
      var debtBefore = Math.max(0, num(economy.simulatedDebtBalance));
      var baseNet = turnRevenue - turnExpenses;
      var pactCount = manager.getEconomicPactCount ? manager.getEconomicPactCount(countryId) : 0;
      var pactBonusRate = manager.getEconomicPactGrowthBonus ? manager.getEconomicPactGrowthBonus(countryId) : 0;
      var diplomaticGrowthBonus = baseNet > 0 ? baseNet * pactBonusRate : 0;
      var net = baseNet + diplomaticGrowthBonus;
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
        lastTurnIncome: round(turnRevenue + diplomaticGrowthBonus),
        lastTurnExpenses: round(turnExpenses),
        lastTurnBaseExpenses: round(baseTurnExpenses),
        lastTurnWartimeExpenseMultiplier: expenseMultiplier,
        lastTurnNet: round(net),
        lastTurnBaseNet: round(baseNet),
        lastTurnDiplomaticGrowthBonus: round(diplomaticGrowthBonus),
        economicPactCount: pactCount,
        economicPactGrowthBonus: pactBonusRate,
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
function spend(manager, countryId, transaction) {
  transaction = transaction || {};
  var country = manager && manager.getCountry(countryId);
  if (!country) return { success: false, reason: "country_not_found" };
  var economy = country.economy || {};
  if (economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined) return { success: false, reason: "treasury_not_initialized" };
  var amount = Number(transaction.amount);
  if (!isFinite(amount) || amount <= 0) return { success: false, reason: "invalid_spending_amount" };
  var category = String(transaction.category || "other").toLowerCase();
  var allowed = ["investment", "infrastructure", "industry", "research", "public_services", "education", "health", "administration", "defense", "other"];
  if (allowed.indexOf(category) === -1) return { success: false, reason: "invalid_spending_category" };
  var transactionId = String(transaction.transactionId || "");
  if (!transactionId) return { success: false, reason: "transaction_id_required" };
  var ledger = Array.isArray(economy.economyTransactions) ? economy.economyTransactions.slice() : [];
  if (ledger.some(function (item) { return item && item.transactionId === transactionId; })) return { success: false, reason: "duplicate_transaction", transactionId: transactionId };
  var cash = Math.max(0, num(economy.treasuryCashBalance));
  if (amount > cash) return { success: false, reason: "insufficient_treasury", available: round(cash), requested: round(amount) };
  var nextCash = round(cash - amount);
  ledger.push({ transactionId: transactionId, category: category, amount: round(amount), reason: String(transaction.reason || ""), gameTime: transaction.gameTime || null, createdAt: Date.now() });
  if (ledger.length > 100) ledger = ledger.slice(ledger.length - 100);
  var investmentCategories = ["investment", "infrastructure", "industry", "research"];
  var patch = {
    budget: nextCash,
    treasuryCashBalance: nextCash,
    economyTransactions: ledger,
    cumulativeSimulationSpending: round(num(economy.cumulativeSimulationSpending) + amount),
    updatedAt: Date.now()
  };
  if (investmentCategories.indexOf(category) !== -1) patch.cumulativeInvestment = round(num(economy.cumulativeInvestment) + amount);
  var result = manager.updateCountryDomain(countryId, "economy", patch, "economy");
  if (!result || !result.success) return { success: false, reason: result && result.reason || "spending_update_failed" };
  return { success: true, transactionId: transactionId, countryId: countryId, category: category, spent: round(amount), remainingTreasury: nextCash };
}
ns.EconomySimulation = { advance: advance, spend: spend, hoursPerYear: HOURS_PER_YEAR };
}(typeof window !== "undefined" ? window : this));
