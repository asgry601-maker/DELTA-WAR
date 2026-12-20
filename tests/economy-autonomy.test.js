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
  "src/ai/economy/economy-autonomy.js"
].forEach(function (file) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
});
var ns = context.DeltaWarAI;
var manager = new ns.AIManager({ autoLoad: false });
function addCountry(id, iso, revenue, expenses, cash) {
  manager.registerCountry({
    countryId: id,
    identity: { iso3: iso, name: iso },
    economy: {
      dataStatus: "available",
      budget: cash,
      treasuryCashBalance: cash,
      simulatedDebtBalance: 0,
      fiscal: {
        referenceYear: 2025,
        annualRevenueUsdBillions: revenue,
        annualExpenditureUsdBillions: expenses
      }
    }
  });
}
addCountry("country-player", "PLY", 365, 0, 10);
addCountry("country-ai", "AIL", 365, 0, 10);
addCountry("country-deficit", "DEF", 100, 200, 10);
manager.playerCountryId = "country-player";

var first = manager.runEconomyCycle("2026-12-20T12:00:00.000Z");
assert.strictEqual(first.success, true);
assert.strictEqual(first.processed, 2);
assert.strictEqual(first.actions.filter(function (x) { return x.countryId === "country-ai"; })[0].investment, 0.1);
assert.strictEqual(manager.getCountry("country-ai").economy.treasuryCashBalance, 9.9);
assert.strictEqual(manager.getCountry("country-ai").economy.cumulativeInvestment, 0.1);
assert.strictEqual(manager.getCountry("country-player").economy.treasuryCashBalance, 10);
assert.strictEqual(manager.getCountry("country-deficit").economy.lastAIInvestment, 0);
assert.strictEqual(manager.getCountry("country-deficit").economy.aiEconomicStatus, "fiscal_consolidation");

var decision = manager.getCountryDecisionHistory("country-ai").filter(function (x) {
  return x.type === "daily_budget_allocation";
})[0];
assert.ok(decision);
assert.strictEqual(decision.status, "executed");

var repeat = manager.runEconomyCycle("2026-12-20T18:00:00.000Z");
assert.strictEqual(repeat.processed, 0);
assert.strictEqual(manager.getCountry("country-ai").economy.treasuryCashBalance, 9.9);

var nextDay = manager.runEconomyCycle("2026-12-21T12:00:00.000Z");
assert.strictEqual(nextDay.processed, 2);
assert.strictEqual(nextDay.actions.filter(function (x) { return x.countryId === "country-ai"; })[0].investment, 0.099);
assert.strictEqual(manager.getCountry("country-ai").economy.treasuryCashBalance, 9.801);
assert.strictEqual(manager.getCountry("country-ai").economy.cumulativeInvestment, 0.199);
console.log("Economy autonomy tests passed: daily AI investment, deficit protection, player exclusion, decision history and 24-hour cadence.");
