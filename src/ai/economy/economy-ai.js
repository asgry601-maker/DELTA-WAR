(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function number(value, fallback) {
  value = Number(value);
  return isFinite(value) ? value : (fallback || 0);
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, number(value, min)));
}
function round(value) {
  return Math.round(value * 1000000) / 1000000;
}
function analyze(economy) {
  economy = economy || {};
  var budget = Math.max(0, number(economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined ? economy.budget : economy.treasuryCashBalance));
  var annualIncome = Math.max(0, number(economy.fiscal && economy.fiscal.annualRevenueUsdBillions !== undefined ? economy.fiscal.annualRevenueUsdBillions : economy.income));
  var annualExpenses = Math.max(0, number(economy.fiscal && economy.fiscal.annualExpenditureUsdBillions !== undefined ? economy.fiscal.annualExpenditureUsdBillions : economy.expenses));
  var hasFiscal = !!(economy.fiscal && economy.fiscal.referenceYear);
  var hasTurn = Number(economy.economyTurnCount) > 0;
  var income = hasTurn ? Math.max(0, number(economy.lastTurnIncome)) : annualIncome;
  var expenses = hasTurn ? Math.max(0, number(economy.lastTurnExpenses)) : annualExpenses;
  var investment = hasTurn ? Math.max(0, number(economy.lastTurnInvestment)) : Math.max(0, number(economy.investment));
  var net = income - expenses - investment;
  var annualSurplus = hasFiscal ? annualIncome - annualExpenses : null;
  var available = hasFiscal ? budget : Math.max(0, budget + net);
  var projected = hasFiscal && hasTurn ? budget + net : (hasFiscal ? null : Math.max(0, budget + net));
  var pressureBase = income > 0 ? income : annualIncome;
  var pressure = pressureBase <= 0 ? 100 : clamp((expenses + investment - income) / pressureBase * 100, 0, 100);
  return {
    budget: round(budget),
    income: round(income),
    expenses: round(expenses),
    annualRevenue: round(annualIncome),
    annualExpenditure: round(annualExpenses),
    investment: round(investment),
    netBalance: round(net),
    projectedBudget: projected === null ? null : round(projected),
    availableForNewSpending: round(available),
    annualFiscalSurplus: annualSurplus === null ? null : round(annualSurplus),
    treasuryCashBalance: economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined ? null : round(budget),
    simulatedDebtBalance: round(Math.max(0, number(economy.simulatedDebtBalance))),
    treasuryStatus: economy.treasuryCashBalance === null || economy.treasuryCashBalance === undefined ? "not_initialized" : "scenario_simulated",
    budgetPressure: round(pressure),
    isDeficit: hasFiscal ? annualSurplus < 0 : net < 0,
    budgetModel: hasFiscal ? (hasTurn ? "annual_fiscal_flows_with_turn_simulation" : "annual_fiscal_flows_only") : "legacy_balance_model",
    referenceYear: hasFiscal ? economy.fiscal.referenceYear : null,
    turnCount: Math.max(0, Math.floor(number(economy.economyTurnCount)))
  };
}
function planBudget(economy, policy) {
  var report = analyze(economy), weights = policy || {};
  var reserveRate = clamp(weights.reserveRate === undefined ? 15 : weights.reserveRate, 0, 80) / 100;
  var investmentRate = clamp(weights.investmentRate === undefined ? 20 : weights.investmentRate, 0, 60) / 100;
  var available = report.availableForNewSpending;
  var reserve = round(available * reserveRate);
  var investment = round(available * investmentRate);
  var flexible = round(Math.max(0, available - reserve - investment));
  return {
    report: report,
    allocation: {
      reserve: reserve,
      investment: investment,
      flexibleSpending: flexible,
      total: round(reserve + investment + flexible)
    },
    planningBasis: report.treasuryStatus === "scenario_simulated" ? "simulated_treasury_cash" : (report.annualFiscalSurplus === null ? "available_balance" : "treasury_not_initialized"),
    reason: report.isDeficit ? "deficit_control_and_reserve_protection" : "balanced_growth_and_reserve"
  };
}
function evaluateInvestment(economy, proposal) {
  economy = economy || {};
  proposal = proposal || {};
  var report = analyze(economy);
  var cost = Math.max(0, number(proposal.cost));
  var benefit = clamp(proposal.expectedBenefit, 0, 100);
  var risk = clamp(proposal.risk, 0, 100);
  var priority = clamp(proposal.priority, 0, 100);
  var available = report.availableForNewSpending;
  var feasible = cost <= available && proposal.ruleCompliant !== false;
  var affordability = cost === 0 ? 100 : clamp(available / cost * 50, 0, 100);
  var score = round(benefit * 0.4 + priority * 0.25 + affordability * 0.2 + (100 - risk) * 0.15);
  return {
    id: proposal.id || null,
    feasible: feasible,
    score: feasible ? score : 0,
    cost: round(cost),
    available: round(available),
    expectedBenefit: benefit,
    risk: risk,
    reason: !feasible ? (cost > available ? "insufficient_available_budget" : "rule_violation") : "weighted_economic_evaluation"
  };
}
function handleRequest(request) {
  var payload = request && request.payload || {};
  if (payload.action === "on_event") {
    var event = payload.event || {};
    return { action: "on_event", received: true, module: "economy", eventId: event.eventId || request.eventId || null, eventType: event.type || "unknown" };
  }
  var economy = payload.economy || {};
  if (payload.action === "analyze") return { action: "analyze", report: analyze(economy) };
  if (payload.action === "plan_budget") return { action: "plan_budget", plan: planBudget(economy, payload.policy) };
  if (payload.action === "evaluate_investment") {
    return { action: "evaluate_investment", evaluation: evaluateInvestment(economy, payload.proposal) };
  }
  throw new Error("unsupported_economy_action");
}
ns.EconomyAI = {
  analyze: analyze,
  planBudget: planBudget,
  evaluateInvestment: evaluateInvestment,
  handleRequest: handleRequest
};
}(typeof window !== "undefined" ? window : this));
