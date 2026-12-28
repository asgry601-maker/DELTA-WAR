(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function CountryRegistry(options) {
  options = options || {};
  this.countries = {};
  this.accessPolicy = options.accessPolicy || null;
}
CountryRegistry.prototype.add = function (data) {
  var country = ns.CountryProfile.create(data);
  var validation = ns.CountryProfile.validate(country);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  if (this.countries[country.countryId]) throw new Error("country_id_already_exists");
  country.aiProfile.personality = ns.Personality.create(country.aiProfile.personality || {});
  country.aiProfile.goals = (country.aiProfile.goals || []).map(function (goal) { return ns.Goals.create(goal); });
  country.aiProfile.memory = (country.aiProfile.memory || []).map(function (record) { return ns.Memory.createRecord(record); });
  this.countries[country.countryId] = country;
  return ns.CountryProfile.clone(country);
};
CountryRegistry.prototype.get = function (countryId) {
  return this.countries[countryId] ? ns.CountryProfile.clone(this.countries[countryId]) : null;
};
CountryRegistry.prototype.listIds = function () {
  return Object.keys(this.countries);
};
CountryRegistry.prototype.updateDomain = function (countryId, domain, patch, actorModule) {
  var country = this.countries[countryId], key;
  if (!country) return { success: false, reason: "country_not_found" };
  if (!ns.CountryProfile.allowedDomains[domain] || domain === "identity") return { success: false, reason: "invalid_or_immutable_domain" };
  if (!this._canWrite(domain, actorModule)) return { success: false, reason: "module_not_authorized_for_domain" };
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { success: false, reason: "invalid_patch" };
  for (key in patch) if (Object.prototype.hasOwnProperty.call(patch, key)) country[domain][key] = ns.CountryProfile.clone(patch[key]);
  if (ns.CountryProfile.touch) ns.CountryProfile.touch(country, domain, actorModule || "system");
  else country.updatedAt = Date.now();
  return { success: true, country: ns.CountryProfile.clone(country) };
};
CountryRegistry.prototype._canWrite = function (domain, actor) {
  var owners = {
    economy: ["economy", "campaign_bridge"], military: ["military", "campaign_bridge"],
    diplomacy: ["diplomacy"], intelligence: ["intelligence"],
    campaignState: ["campaign_bridge"],
    geography: ["world"], infrastructure: ["economy", "world"],
    aiProfile: ["country", "core"]
  };
  if (actor === "core" && domain !== "identity") return true;
  return !!(owners[domain] && owners[domain].indexOf(actor) !== -1);
};
ns.CountryRegistry = CountryRegistry;
}(typeof window !== "undefined" ? window : this));