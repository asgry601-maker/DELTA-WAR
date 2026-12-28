(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var allowedDomains = {
  identity: true, economy: true, military: true, diplomacy: true, campaignState: true,
  geography: true, infrastructure: true, intelligence: true, aiProfile: true
};
var defaults = {
  economy: { budget: 0, income: 0, expenses: 0, investment: 0, dataStatus: "unavailable", source: null, updatedAt: null, wartimeExpenseMultiplier: 1, activeWarCount: 0, economicPartnerCount: 0 },
  military: { strength: 0, technology: 0, forces: {}, facilities: [], readiness: 0, activeWarCount: 0, mobilizationLevel: 0, alliedDefenseCommitments: [], alliedWars: [] },
  diplomacy: { foreignPolicy: "balanced", obligations: [], organizations: [], pendingProposals: [] },
  geography: { provinces: [], seaAccess: false, position: null, borders: [] },
  infrastructure: { factories: [], ports: [], airports: [], level: 0 },
  intelligence: { reports: [], knownInformation: {}, counterintelligence: 0 },
  aiProfile: { personality: null, goals: [], memory: [], decisionState: {} },
  campaignState: { activeWars: [], defensePartners: [], economicPartners: [], alliedWars: [], processedEventIds: [] }
};
function copy(value) {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value));
}
function mergeDefaults(value, fallback) {
  var result = copy(fallback), key;
  value = value && typeof value === "object" ? value : {};
  for (key in value) if (Object.prototype.hasOwnProperty.call(value, key)) result[key] = copy(value[key]);
  return result;
}
function makeCountryId(seed) {
  if (seed && String(seed).trim()) return "country-" + String(seed).toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  return "country-" + ns.MessageFormat.makeId("id");
}
function createCountry(data) {
  data = data || {};
  var identity = data.identity || {};
  var id = data.countryId || identity.countryId || makeCountryId(identity.iso3 || identity.iso2 || identity.name);
  var country = {
    countryId: id,
    schemaVersion: 1,
    dataModelVersion: 2,
    revision: 0,
    domainRevisions: {},
    createdAt: Date.now(),
    identity: mergeDefaults(identity, {
      countryId: id, name: "Unknown country", iso2: null, iso3: null, flag: null,
      capital: null, leader: null, leaderTitle: null, government: null,
      governmentType: null, officialName: null, politicalStatus: "sovereign",
      continent: null, region: null, currency: null, population: null, areaKm2: null
    })
  };
  country.identity.countryId = id;
  Object.keys(defaults).forEach(function (domain) {
    country[domain] = mergeDefaults(data[domain], defaults[domain]);
  });
  country.updatedAt = Date.now();
  return country;
}
function migrate(country) {
  if (!country || typeof country !== "object" || Array.isArray(country)) return null;
  var source = copy(country), normalized = createCountry(source);
  Object.keys(allowedDomains).forEach(function (domain) {
    if (source[domain] && typeof source[domain] === "object" && !Array.isArray(source[domain])) {
      normalized[domain] = mergeDefaults(source[domain], defaults[domain] || {});
    }
  });
  normalized.countryId = source.countryId || normalized.countryId;
  normalized.identity = mergeDefaults(source.identity, normalized.identity);
  normalized.identity.countryId = normalized.countryId;
  normalized.schemaVersion = Number(source.schemaVersion) || 1;
  normalized.dataModelVersion = 2;
  normalized.revision = Math.max(0, Number(source.revision) || 0);
  normalized.domainRevisions = mergeDefaults(source.domainRevisions, {});
  normalized.createdAt = source.createdAt || normalized.createdAt;
  normalized.updatedAt = source.updatedAt || Date.now();
  return normalized;
}
function validateCountry(country) {
  var errors = [], key;
  if (!country || typeof country !== "object") return { valid: false, errors: ["Country must be an object."] };
  if (!country.countryId || typeof country.countryId !== "string") errors.push("Stable countryId is required.");
  if (!country.identity || country.identity.countryId !== country.countryId) errors.push("Identity countryId must match the root countryId.");
  for (key in allowedDomains) {
    if (Object.prototype.hasOwnProperty.call(allowedDomains, key) &&
        (!country[key] || typeof country[key] !== "object" || Array.isArray(country[key]))) {
      errors.push("Missing or invalid country domain: " + key);
    }
  }
  return { valid: errors.length === 0, errors: errors };
}
function mergeDomain(country, domain, patch, actorModule) {
  if (!country || !allowedDomains[domain] || domain === "identity") return { success: false, reason: "invalid_country_or_domain" };
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { success: false, reason: "invalid_domain_patch" };
  var current = country[domain] && typeof country[domain] === "object" ? country[domain] : {};
  Object.keys(patch).forEach(function (key) { current[key] = copy(patch[key]); });
  country[domain] = current;
  touch(country, domain, actorModule);
  return { success: true, country: country, domain: domain, revision: country.revision };
}
function touch(country, domain, actorModule) {
  if (!country) return;
  country.revision = Math.max(0, Number(country.revision) || 0) + 1;
  country.updatedAt = Date.now();
  country.domainRevisions = country.domainRevisions || {};
  if (domain) country.domainRevisions[domain] = {
    revision: country.revision, updatedAt: country.updatedAt, updatedBy: actorModule || "system"
  };
}
ns.CountryProfile = {
  create: createCountry,
  migrate: migrate,
  validate: validateCountry,
  mergeDomain: mergeDomain,
  touch: touch,
  clone: copy,
  allowedDomains: allowedDomains,
  dataModelVersion: 2
};
}(typeof window !== "undefined" ? window : this));
