"use strict";
var assert = require("assert");
var fs = require("fs");
var vm = require("vm");
var context = { console: console, Date: Date, Math: Math, JSON: JSON };
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync("src/ai/intelligence/intelligence-simulation.js", "utf8"), context);
var countries = {
  "country-player": { countryId: "country-player", identity: { name: "Player" }, intelligence: { spyNetwork: 70, counterintelligence: 40, reports: [], knownInformation: {} } },
  "country-target": { countryId: "country-target", identity: { name: "Target" }, economy: { treasuryCashBalance: 12, fiscal: { gdpUsdBillions: 100, annualRevenueUsdBillions: 20 } }, military: { strength: 60, readiness: 55, technology: 40 }, intelligence: { counterintelligence: 25 }, infrastructure: { level: 4 } }
,  "country-target-two": { countryId: "country-target-two", identity: { name: "Target Two" }, economy: { treasuryCashBalance: 5 }, military: { strength: 35, technology: 20 }, intelligence: { counterintelligence: 20 } },
  "country-target-three": { countryId: "country-target-three", identity: { name: "Target Three" }, economy: {}, military: { strength: 20, technology: 10 }, intelligence: { counterintelligence: 10 } }
};
var manager = {
  getCountry: function (id) { return countries[id] || null; },
  updateCountryDomain: function (id, domain, patch) { if (!countries[id]) return { success: false }; Object.keys(patch).forEach(function (k) { countries[id][domain][k] = patch[k]; }); return { success: true }; },
  saveAI: function () { return { success: true }; },
  log: function () {}
};
var first = context.DeltaWarAI.IntelligenceSimulation.gather(manager, "country-player", "country-target", "economy", "2026-12-20T00:00:00Z");
assert.strictEqual(first.success, true);
assert.strictEqual(countries["country-player"].intelligence.dailyOperations.count, 1);
assert.strictEqual(countries["country-player"].intelligence.reports.length, 1);
assert.strictEqual(countries["country-player"].intelligence.knownInformation["country-target"].economy !== undefined, first.report.success);
var second = context.DeltaWarAI.IntelligenceSimulation.gather(manager, "country-player", "country-target-two", "military", "2026-12-20T05:00:00Z");
assert.strictEqual(second.success, true);
var third = context.DeltaWarAI.IntelligenceSimulation.gather(manager, "country-player", "country-target-three", "technology", "2026-12-20T10:00:00Z");
assert.strictEqual(third.success, false);
assert.strictEqual(third.reason, "daily_operation_limit_reached");
var duplicateTarget = context.DeltaWarAI.IntelligenceSimulation.gather(manager, "country-player", "country-target", "technology", "2026-12-20T11:00:00Z");
assert.strictEqual(duplicateTarget.success, false);
assert.strictEqual(duplicateTarget.reason, "target_already_selected_today");
var nextDay = context.DeltaWarAI.IntelligenceSimulation.gather(manager, "country-player", "country-target-three", "technology", "2026-12-21T00:00:00Z");
assert.strictEqual(nextDay.success, true);
var upgrade = context.DeltaWarAI.IntelligenceSimulation.upgrade(manager, "country-player", "spyNetwork");
assert.strictEqual(upgrade.success, true);
assert.strictEqual(upgrade.level, 73);
console.log("Intelligence simulation tests passed.");
