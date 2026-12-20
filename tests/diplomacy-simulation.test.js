"use strict";
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var root = path.resolve(__dirname, "..");
var context = { console: console, Date: Date, Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number, Boolean: Boolean, RegExp: RegExp, Error: Error, isFinite: isFinite, parseInt: parseInt, setTimeout: setTimeout, clearTimeout: clearTimeout };
context.window = context;
vm.createContext(context);
var scripts = [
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
  "src/ai/diplomacy/diplomacy-simulation.js"
];
scripts.forEach(function (file) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
});
var ns = context.DeltaWarAI;
var manager = new ns.AIManager({ autoLoad: false });
manager.registerCountry({
  countryId: "country-player",
  identity: { name: "Playerland", iso3: "PLY" },
  diplomacy: { organizations: [{ organizationId: "TEST", status: "member" }] },
  economy: { dataStatus: "available", fiscal: { referenceYear: 2025, annualRevenueUsdBillions: 365, annualExpenditureUsdBillions: 0 }, treasuryCashBalance: 10, simulatedDebtBalance: 0 },
  military: { strength: 50 }
});
manager.registerCountry({
  countryId: "country-ai",
  identity: { name: "Ailand", iso3: "AIL" },
  diplomacy: { organizations: [{ organizationId: "TEST", status: "member" }] },
  economy: { dataStatus: "available", fiscal: { referenceYear: 2025, annualRevenueUsdBillions: 365, annualExpenditureUsdBillions: 0 }, treasuryCashBalance: 10, simulatedDebtBalance: 0 },
  military: { strength: 50 }
});
manager.playerCountryId = "country-player";
manager.setRelationship({ countryA: "country-player", countryB: "country-ai", relation: 40, trust: 60, tension: 10 });
manager.updateCountryDomain("country-ai", "diplomacy", { aiLastRoutineAt: "2026-12-13T12:00:00.000Z" }, "diplomacy");
var cycle = manager.runDiplomacyCycle("2026-12-14T12:00:00.000Z");
var player = manager.getCountry("country-player");
var pending = (player.diplomacy.pendingProposals || []).filter(function (p) { return p.status === "pending"; });
if (!cycle.success || pending.length !== 1 || pending[0].type !== "economic_pact") throw new Error("AI did not create the expected player proposal.");
var response = manager.respondToDiplomaticProposal("country-player", pending[0].proposalId, true, "2026-12-14T12:05:00Z");
if (!response.success || manager.getEconomicPactCount("country-player") !== 1 || manager.getEconomicPactGrowthBonus("country-player") !== 0.1) throw new Error("Economic pact acceptance or growth bonus failed.");
var peace = ns.DiplomacySimulation.applyTreaty(manager, "country-player", "country-ai", "peace_pact", "2026-12-14T12:06:00Z");
if (!peace.success) throw new Error("Peace pact setup failed.");
var blockedBreak = manager.cancelDiplomaticTreaty("country-player", "country-ai", "peace_pact", "2026-12-14T12:07:00Z");
if (blockedBreak.success || blockedBreak.reason !== "peace_pact_break_requires_relations_at_or_below_minus_30") throw new Error("Peace pact break threshold was not enforced.");
var currentRelationship = manager.getRelationship("country-player", "country-ai");
currentRelationship.relation = -30;
manager.setRelationship(currentRelationship);
var allowedBreak = manager.cancelDiplomaticTreaty("country-player", "country-ai", "peace_pact", "2026-12-14T12:08:00Z");
if (!allowedBreak.success) throw new Error("Peace pact could not be broken at the allowed threshold.");
var economy = manager.getCountry("country-player").economy;
if (!economy || economy.economyTurnCount) { /* turn is checked after simulation */ }
var advanced = manager.advanceEconomy(5, "2026-12-14T12:10:00Z");
var after = manager.getCountry("country-player").economy;
if (!advanced.success || !(Number(after.lastTurnDiplomaticGrowthBonus) > 0) || Number(after.economicPactCount) !== 1) throw new Error("Economic pact bonus was not applied to the economy simulation.");
var beforeRelation = manager.getRelationship("country-player", "country-ai").relation;
manager.createEvent({ type: "treaty_violated", countries: ["country-player", "country-ai"], importance: "high", data: { treatyType: "economic_pact" } });
var afterRelation = manager.getRelationship("country-player", "country-ai");
if (!(afterRelation.relation < beforeRelation) || !(afterRelation.trust < 60) || afterRelation.violatedTreaties.indexOf("economic_pact") === -1) throw new Error("Immediate treaty-violation reaction failed.");
if (!manager.listNews({ category: "diplomacy" }).length) throw new Error("Diplomacy news was not created.");
var relationBeforeAction = manager.getRelationship("country-player", "country-ai").relation;
var relationAction = manager.changeDiplomaticRelations("country-player", "country-ai", 1, "2026-12-14T12:15:00Z");
if (!relationAction.success || manager.getRelationship("country-player", "country-ai").relation !== relationBeforeAction + 1) throw new Error("Player relation improvement action failed.");
var invalidOffer = manager.proposeDiplomaticTreaty("country-player", "country-ai", "economic_pact", "2026-12-14T12:16:00Z");
if (invalidOffer.success || invalidOffer.reason !== "relations_must_exceed_30") throw new Error("Economic pact relation threshold was not enforced.");
var war = manager.declareDiplomaticWar("country-player", "country-ai", "2026-12-14T12:17:00Z");
if (!war.success || manager.getRelationship("country-player", "country-ai").conflictStatus !== "active_war") throw new Error("War declaration action failed.");
var ceasefire = manager.requestCeasefire("country-player", "country-ai", "2026-12-14T12:18:00Z");
if (!ceasefire.success || manager.getRelationship("country-player", "country-ai").conflictStatus !== "none") throw new Error("Ceasefire action failed.");
var cancelledEconomic = manager.cancelDiplomaticTreaty("country-player", "country-ai", "economic_pact", "2026-12-14T12:18:30Z");
if (!cancelledEconomic.success) throw new Error("Economic pact reset for player-offer test failed.");
var offerRecord = manager.getRelationship("country-player", "country-ai");
offerRecord.relation = 50;
offerRecord.trust = 70;
manager.setRelationship(offerRecord);
var offer = manager.proposeDiplomaticTreaty("country-player", "country-ai", "economic_pact", "2026-12-14T12:19:00Z");
if (!offer.success || !offer.accepted || manager.getEconomicPactCount("country-player") !== 1) throw new Error("Player treaty offer action failed.");
console.log("Diplomacy integration tests passed: AI proposal, player response, treaty thresholds, relation controls, player offer, war and ceasefire, economy bonus, immediate event reaction, news.");
