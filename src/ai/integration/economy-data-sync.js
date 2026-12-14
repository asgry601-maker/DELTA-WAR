(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var fields = ["budget", "income", "expenses", "investment"];
function normalize(data) {
  if (!data || typeof data !== "object") return { success: false, reason: "economy_data_missing" };
  var result = {}, i, key, value;
  for (i = 0; i < fields.length; i += 1) {
    key = fields[i];
    value = data[key];
    if (value === undefined || value === null || value === "" || !isFinite(Number(value)) || Number(value) < 0) {
      return { success: false, reason: "invalid_economy_field:" + key };
    }
    result[key] = Number(value);
  }
  result.dataStatus = "available";
  result.source = data.source || "game-economy";
  result.updatedAt = data.updatedAt || Date.now();
  return { success: true, economy: result };
}
function readGameProvider(countryId) {
  var game = root.DeltaWarGame;
  if (!game || !game.economy || typeof game.economy.getCountryEconomy !== "function") {
    return { success: false, reason: "game_economy_provider_unavailable" };
  }
  try {
    var data = game.economy.getCountryEconomy(countryId);
    if (!data) return { success: false, reason: "country_economy_unavailable" };
    return normalize(data);
  } catch (error) {
    return { success: false, reason: "game_economy_provider_error" };
  }
}
function syncCountry(manager, countryId, data) {
  if (!manager || !countryId) return { success: false, reason: "invalid_sync_target" };
  var normalized = normalize(data);
  if (!normalized.success) return normalized;
  var result = manager.updateCountryDomain(countryId, "economy", normalized.economy, "economy");
  if (!result || !result.success) return { success: false, reason: result && result.reason || "economy_sync_rejected" };
  return { success: true, countryId: countryId, economy: normalized.economy };
}
function syncGame(manager, countryIds) {
  if (!root.DeltaWarGame || !root.DeltaWarGame.economy ||
      typeof root.DeltaWarGame.economy.getCountryEconomy !== "function") {
    return { success: false, reason: "game_economy_provider_unavailable", synced: 0, skipped: Array.isArray(countryIds) ? countryIds.length : 0 };
  }
  var ids = Array.isArray(countryIds) ? countryIds : [];
  var synced = 0, skipped = [], self = this;
  ids.forEach(function (countryId) {
    var data = readGameProvider(countryId);
    if (!data.success) { skipped.push({ countryId: countryId, reason: data.reason }); return; }
    var result = syncCountry(manager, countryId, data.economy);
    if (result.success) synced += 1;
    else skipped.push({ countryId: countryId, reason: result.reason });
  });
  return { success: skipped.length === 0, synced: synced, skipped: skipped };
}
ns.EconomyDataSync = {
  normalize: normalize,
  readGameProvider: readGameProvider,
  syncCountry: syncCountry,
  syncGame: syncGame,
  requiredFields: fields.slice()
};
}(typeof window !== "undefined" ? window : this));
