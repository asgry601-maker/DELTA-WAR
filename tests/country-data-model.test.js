"use strict";
var assert = require("assert");
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var sandbox = { window: { DeltaWarAI: { MessageFormat: { makeId: function () { return "test-id"; } } } } };
var root = path.resolve(__dirname, "..");
vm.runInNewContext(fs.readFileSync(path.join(root, "src/ai/country/country-profile.js"), "utf8"), sandbox);
vm.runInNewContext(fs.readFileSync(path.join(root, "src/ai/news/news-engine.js"), "utf8"), sandbox);
var profile = sandbox.window.DeltaWarAI.CountryProfile;
var country = profile.create({ identity: { iso3: "IRN", name: "Iran", leader: "Test Leader" }, economy: { budget: 12 } });
assert.strictEqual(country.countryId, "country-irn");
assert.strictEqual(country.dataModelVersion, 2);
assert.strictEqual(country.identity.leader, "Test Leader");
assert.strictEqual(profile.validate(country).valid, true);
var legacy = profile.migrate({
  countryId: "country-deu", schemaVersion: 1,
  identity: { countryId: "country-deu", iso3: "DEU", name: "Germany" },
  economy: { budget: 25 }, military: { strength: 10 }
});
assert.strictEqual(legacy.dataModelVersion, 2);
assert.strictEqual(legacy.economy.budget, 25);
assert.ok(legacy.diplomacy && legacy.geography && legacy.intelligence && legacy.aiProfile);
var priorRevision = legacy.revision;
var update = profile.mergeDomain(legacy, "economy", { budget: 30 }, "economy");
assert.strictEqual(update.success, true);
assert.strictEqual(legacy.economy.budget, 30);
assert.strictEqual(legacy.revision, priorRevision + 1);
assert.strictEqual(legacy.domainRevisions.economy.updatedBy, "economy");
var news = new sandbox.window.DeltaWarAI.NewsEngine();
var created = news.createFromEvent({
  eventId: "event-test", source: "game", type: "economic_pact_signed",
  countries: ["country-irn", "country-deu"], data: { newsTitle: "Economic pact" }
});
assert.strictEqual(created.success, true);
assert.strictEqual(created.item.category, "economy");
assert.strictEqual(news.getUnreadCounts().economy, 1);
console.log("Country data model and news tests passed.");
