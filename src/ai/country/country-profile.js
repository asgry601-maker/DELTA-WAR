(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var allowedDomains = {
  identity: true, economy: true, military: true, diplomacy: true,
  geography: true, infrastructure: true, intelligence: true, aiProfile: true
};
function copy(value) {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value));
}
function makeCountryId(seed) {
  if (seed && String(seed).trim()) return "country-" + String(seed).toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  return "country-" + ns.MessageFormat.makeId("id");
}
function createCountry(data) {
  data = data || {};
  var identity = data.identity || {};
  var id = data.countryId || identity.countryId || makeCountryId(identity.iso3 || identity.iso2 || identity.name);
  return {
    countryId: id,
    schemaVersion: 1,
    identity: {
      countryId: id,
      name: identity.name || "Unknown country",
      iso2: identity.iso2 || null,
      iso3: identity.iso3 || null,
      flag: identity.flag || null,
      capital: identity.capital || null,
      politicalStatus: identity.politicalStatus || "sovereign"
    },
    economy: copy(data.economy || { budget: 0, income: 0, expenses: 0, investment: 0, dataStatus: "unavailable", source: null, updatedAt: null }),
    military: copy(data.military || { strength: 0, technology: 0, forces: {} }),
    diplomacy: copy(data.diplomacy || { foreignPolicy: "balanced", obligations: [] }),
    geography: copy(data.geography || { provinces: [], seaAccess: false, position: null }),
    infrastructure: copy(data.infrastructure || { factories: [], ports: [], airports: [], level: 0 }),
    intelligence: copy(data.intelligence || { reports: [], knownInformation: {} }),
    aiProfile: copy(data.aiProfile || { personality: null, goals: [], memory: [], decisionState: {} }),
    updatedAt: Date.now()
  };
}
function validateCountry(country) {
  var errors = [], key;
  if (!country || typeof country !== "object") return { valid: false, errors: ["Country must be an object."] };
  if (!country.countryId || typeof country.countryId !== "string") errors.push("Stable countryId is required.");
  if (!country.identity || country.identity.countryId !== country.countryId) errors.push("Identity countryId must match the root countryId.");
  for (key in allowedDomains) if (Object.prototype.hasOwnProperty.call(allowedDomains, key) && !country[key]) errors.push("Missing country domain: " + key);
  return { valid: errors.length === 0, errors: errors };
}
ns.CountryProfile = {
  create: createCountry,
  validate: validateCountry,
  clone: copy,
  allowedDomains: allowedDomains
};
}(typeof window !== "undefined" ? window : this));