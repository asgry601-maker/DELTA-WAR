"use strict";
var assert = require("assert");
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var root = path.resolve(__dirname, "..");
var context = {
  console: console, Date: Date, Math: Math, JSON: JSON, Object: Object,
  Array: Array, String: String, Number: Number, Boolean: Boolean,
  RegExp: RegExp, Error: Error, isFinite: isFinite, parseInt: parseInt
};
context.window = context;
vm.createContext(context);
[
  "src/ai/communication/message-format.js",
  "src/ai/communication/request-validator.js",
  "src/ai/core/priority-manager.js",
  "src/ai/core/dependency-manager.js",
  "src/ai/core/resource-manager.js",
  "src/ai/core/decision-engine.js",
  "src/ai/core/ai-core.js",
  "src/ai/country/personality.js",
  "src/ai/economy/economy-ai.js",
  "src/ai/economy/economy-simulation.js",
  "src/ai/diplomacy/diplomacy-ai.js",
  "src/ai/military/military-ai.js",
  "src/ai/events/event-system.js",
  "src/ai/news/news-engine.js",
  "src/ai/country/goals.js",
  "src/ai/country/memory.js",
  "src/ai/country/country-profile.js",
  "src/ai/country/country-ai.js",
  "src/ai/storage/decision-history.js",
  "src/ai/storage/ai-save.js",
  "src/ai/storage/ai-load.js",
  "src/ai/monitor/ai-logger.js",
  "src/ai/monitor/ai-monitor.js",
  "src/ai/ai-manager.js",
  "src/ai/military/military-autonomy.js"
].forEach(function (file) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
});
var ns = context.DeltaWarAI;
var manager = new ns.AIManager({ autoLoad: false });
function addCountry(id, iso, revenue, expenses, cash, readiness) {
  manager.registerCountry({
    countryId: id,
    identity: { iso3: iso, name: iso },
    economy: {
      dataStatus: "available", budget: cash, treasuryCashBalance: cash,
      simulatedDebtBalance: 0,
      fiscal: { referenceYear: 2025, annualRevenueUsdBillions: revenue, annualExpenditureUsdBillions: expenses }
    },
    military: {
      strength: 60, readiness: readiness || 40, equipmentCondition: 55,
      training: 45, logisticsCapacity: 50, technology: 30
    }
  });
}
addCountry("country-player", "PLY", 365, 0, 10, 40);
addCountry("country-ai", "AIL", 365, 0, 10, 40);
addCountry("country-deficit", "DEF", 100, 200, 10, 40);
manager.playerCountryId = "country-player";

var first = manager.runMilitaryCycle("2026-12-20T12:00:00.000Z");
assert.strictEqual(first.success, true);
assert.strictEqual(first.processed, 2);
var ai = manager.getCountry("country-ai");
assert.strictEqual(first.actions.filter(function (x) { return x.countryId === "country-ai"; })[0].spending, 0.05);
assert.strictEqual(ai.economy.treasuryCashBalance, 9.95);
assert.strictEqual(ai.economy.cumulativeInvestment || 0, 0);
assert.strictEqual(ai.military.readiness, 40);
assert.strictEqual(ai.military.equipmentCondition, 55);
assert.ok(ai.military.technology > 30);
assert.strictEqual(first.actions.filter(function (x) { return x.countryId === "country-ai"; })[0].improvementTarget, "technology_development");
assert.strictEqual(manager.getCountry("country-player").economy.treasuryCashBalance, 10);
assert.strictEqual(manager.getCountry("country-player").military.readiness, 40);
var deficit = manager.getCountry("country-deficit");
assert.strictEqual(deficit.military.lastAIMilitarySpending, 0);
assert.strictEqual(deficit.military.aiMilitaryStatus, "fiscal_hold");
var decision = manager.getCountryDecisionHistory("country-ai").filter(function (x) {
  return x.type === "daily_defense_budget_allocation";
})[0];
assert.ok(decision);
assert.strictEqual(decision.status, "executed");
var repeat = manager.runMilitaryCycle("2026-12-20T18:00:00.000Z");
assert.strictEqual(repeat.processed, 0);
assert.strictEqual(manager.getCountry("country-ai").economy.treasuryCashBalance, 9.95);
var nextDay = manager.runMilitaryCycle("2026-12-21T12:00:00.000Z");
assert.strictEqual(nextDay.processed, 2);
assert.strictEqual(nextDay.actions.filter(function (x) { return x.countryId === "country-ai"; })[0].spending, 0.04975);
assert.strictEqual(manager.getCountry("country-ai").economy.treasuryCashBalance, 9.90025);
console.log("Military autonomy tests passed: abstract readiness updates, defense spending, deficit protection, player exclusion and 24-hour cadence.");
