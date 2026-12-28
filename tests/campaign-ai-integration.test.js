"use strict";
var assert = require("assert");
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var root = path.resolve(__dirname, "..");
var storageData = {};
var storage = {
  getItem: function (key) { return Object.prototype.hasOwnProperty.call(storageData, key) ? storageData[key] : null; },
  setItem: function (key, value) { storageData[key] = String(value); }
};
var context = {
  console: console, Date: Date, Math: Math, JSON: JSON, Object: Object,
  Array: Array, String: String, Number: Number, Boolean: Boolean,
  RegExp: RegExp, Error: Error, isFinite: isFinite, parseInt: parseInt,
  setTimeout: setTimeout, clearTimeout: clearTimeout, localStorage: storage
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
  "src/ai/economy/economy-autonomy.js",
  "src/ai/military/military-autonomy.js",
  "src/ai/diplomacy/diplomacy-simulation.js",
  "src/ai/integration/campaign-state-bridge.js"
].forEach(function (file) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
});
var ns = context.DeltaWarAI;
var manager = new ns.AIManager({ autoLoad: false });
function addCountry(id, iso, name, cash) {
  manager.registerCountry({
    countryId: id,
    identity: { iso3: iso, name: name },
    economy: {
      dataStatus: "available", source: "integration-test",
      budget: cash, income: 365, expenses: 0, investment: 0,
      treasuryCashBalance: cash, simulatedDebtBalance: 0,
      fiscal: { referenceYear: 2025, annualRevenueUsdBillions: 365, annualExpenditureUsdBillions: 182.5 }
    },
    military: {
      strength: 55, readiness: 40, equipmentCondition: 55,
      training: 45, logisticsCapacity: 50, technology: 30
    },
    diplomacy: { organizations: [{ organizationId: "TEST_ORG", status: "member" }] }
  });
}
addCountry("country-player", "PLY", "Playerland", 10);
addCountry("country-ai", "AIL", "Ailand", 10);
manager.playerCountryId = "country-player";
manager.setRelationship({
  countryA: "country-player", countryB: "country-ai",
  relation: 45, trust: 65, tension: 5
});
var gameTime = "2026-12-20T12:00:00.000Z";
var economyAdvance = manager.advanceEconomy(5, gameTime);
assert.strictEqual(economyAdvance.success, true);
var economyCycle = manager.runEconomyCycle(gameTime);
var militaryCycle = manager.runMilitaryCycle(gameTime);
var diplomacyCycle = manager.runDiplomacyCycle(gameTime);
assert.strictEqual(economyCycle.success, true);
assert.strictEqual(militaryCycle.success, true);
assert.strictEqual(diplomacyCycle.success, true);
var alliance = ns.DiplomacySimulation.applyTreaty(manager, "country-player", "country-ai", "mutual_defense", gameTime);
assert.strictEqual(alliance.success, true);
assert.deepStrictEqual(Array.from(manager.getCountry("country-player").military.alliedDefenseCommitments), ["country-ai"]);
assert.strictEqual(manager.getCountry("country-player").economy.economicPartnerCount, 0);
var allianceBreak = ns.DiplomacySimulation.cancelTreaty(manager, "country-player", "country-ai", "mutual_defense", gameTime);
assert.strictEqual(allianceBreak.success, true);
manager.updateCountryDomain("country-player", "military", { mobilizationLevel: 32 }, "integration_test");
assert.strictEqual(manager.getCountry("country-player").military.mobilizationLevel, 32, "pre-war mobilization setup must be retained");
var hostileRelationship = manager.getRelationship("country-player", "country-ai");
hostileRelationship.relation = -31;
manager.setRelationship(hostileRelationship);
var war = manager.declareDiplomaticWar("country-player", "country-ai", gameTime);
assert.strictEqual(war.success, true);
assert.strictEqual(manager.getCountry("country-player").military.activeWarCount, 1);
assert.strictEqual(manager.getCountry("country-ai").military.activeWarCount, 1);
assert.strictEqual(manager.getCountry("country-player").military.mobilizationLevel, 65);
assert.strictEqual(manager.getCountry("country-player").campaignState.preWarMobilizationLevel, 32, "campaign bridge must save the pre-war mobilization baseline");
assert.strictEqual(manager.getCountry("country-player").economy.wartimeExpenseMultiplier, 1.02);
var warEconomyBefore = manager.getCountry("country-player").economy.treasuryCashBalance;
var warAdvance = manager.advanceEconomy(5, "2026-12-20T17:00:00.000Z");
assert.strictEqual(warAdvance.success, true);
assert.ok(manager.getCountry("country-player").economy.lastTurnExpenses >
  manager.getCountry("country-player").economy.lastTurnBaseExpenses);
var ceasefire = manager.requestCeasefire("country-player", "country-ai", "2026-12-20T18:00:00.000Z");
assert.strictEqual(ceasefire.success, true);
assert.strictEqual(manager.getCountry("country-player").military.activeWarCount, 0);
assert.strictEqual(manager.getCountry("country-player").military.mobilizationLevel, 32);
assert.strictEqual(manager.getCountry("country-player").campaignState.preWarMobilizationLevel, null);
assert.strictEqual(manager.getCountry("country-player").economy.wartimeExpenseMultiplier, 1);
assert.strictEqual(manager.getCountry("country-player").campaignState.activeWars.length, 0);

var ai = manager.getCountry("country-ai");
assert.ok(ai.economy.economyTransactions.some(function (x) { return x.category === "investment"; }));
assert.ok(ai.economy.economyTransactions.some(function (x) { return x.category === "defense"; }));
assert.ok(ai.military.readiness > 40);
assert.ok(ai.military.aiLastRoutineAt);
assert.ok(ai.economy.aiLastRoutineAt);
var player = manager.getCountry("country-player");
assert.strictEqual(Array.isArray(player.economy.economyTransactions) ? player.economy.economyTransactions.length : 0, 0);
assert.strictEqual(player.military.readiness, 40);
var pending = (player.diplomacy.pendingProposals || []).filter(function (x) { return x.status === "pending"; });
assert.strictEqual(pending.length, 1);
assert.strictEqual(pending[0].type, "economic_pact");
assert.ok(manager.listNews({ category: "diplomacy" }).length > 0);
assert.ok(manager.getCountryDecisionHistory("country-ai").some(function (x) { return x.module === "economy"; }));
assert.ok(manager.getCountryDecisionHistory("country-ai").some(function (x) { return x.module === "military"; }));
assert.strictEqual(manager.saveAI().success, true);
var restored = new ns.AIManager();
assert.strictEqual(restored.lastLoadResult.success, true);
assert.strictEqual(restored.playerCountryId, "country-player");
assert.strictEqual(restored.getCountry("country-ai").economy.economyTransactions.length, 2);
assert.strictEqual(restored.getCountry("country-player").diplomacy.pendingProposals[0].status, "pending");
console.log("Campaign AI integration tests passed: economy, military, diplomacy, player exclusion, news, decisions and save/load persistence.");
