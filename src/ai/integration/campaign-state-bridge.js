(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function list(value) { return Array.isArray(value) ? value : []; }
function unique(values) {
  var seen = {}, result = [];
  values.forEach(function (value) {
    if (value && !seen[value]) { seen[value] = true; result.push(value); }
  });
  return result;
}
function relationshipRecords(manager) {
  return manager && manager.relationships && manager.relationships.records || {};
}
function summarizeCountry(manager, countryId) {
  var wars = [], defensePartners = [], economicPartners = [], alliedWars = [];
  var records = relationshipRecords(manager);
  Object.keys(records).forEach(function (key) {
    var record = records[key];
    if (!record || (record.countryA !== countryId && record.countryB !== countryId)) return;
    var otherId = record.countryA === countryId ? record.countryB : record.countryA;
    var treaties = list(record.treaties);
    if (record.conflictStatus === "active_war") wars.push(otherId);
    if (treaties.indexOf("mutual_defense") !== -1) {
      defensePartners.push(otherId);
      if (record.conflictStatus !== "active_war") {
        Object.keys(records).forEach(function (otherKey) {
          var alliedRecord = records[otherKey];
          if (!alliedRecord || alliedRecord.conflictStatus !== "active_war") return;
          if ((alliedRecord.countryA === otherId && alliedRecord.countryB !== countryId) ||
              (alliedRecord.countryB === otherId && alliedRecord.countryA !== countryId)) {
            alliedWars.push(otherId + "::" + (alliedRecord.countryA === otherId ? alliedRecord.countryB : alliedRecord.countryA));
          }
        });
      }
    }
    if (treaties.indexOf("economic_pact") !== -1) economicPartners.push(otherId);
  });
  return {
    activeWars: unique(wars).sort(),
    defensePartners: unique(defensePartners).sort(),
    economicPartners: unique(economicPartners).sort(),
    alliedWars: unique(alliedWars).sort()
  };
}
function syncCountry(manager, countryId, event) {
  var country = manager.getCountry(countryId);
  if (!country) return { success: false, reason: "country_not_found", countryId: countryId };
  var summary = summarizeCountry(manager, countryId);
  var military = country.military || {}, economy = country.economy || {};
  var campaignState = country.campaignState || {};
  var processed = list(campaignState.processedEventIds).slice();
  var eventId = event && event.eventId || null;
  if (eventId && processed.indexOf(eventId) !== -1) return { success: true, skipped: true, countryId: countryId };
  if (eventId) {
    processed.push(eventId);
    if (processed.length > 100) processed = processed.slice(-100);
  }
  var warCount = summary.activeWars.length;
  var wasAtWar = list(campaignState.activeWars).length > 0;
  var currentMobilization = Number(military.mobilizationLevel);
  if (!isFinite(currentMobilization) || currentMobilization < 0) currentMobilization = 0;
  var preWarMobilizationLevel = campaignState.preWarMobilizationLevel;
  var hasPreWarMobilization = preWarMobilizationLevel !== null && preWarMobilizationLevel !== undefined &&
    isFinite(Number(preWarMobilizationLevel)) && Number(preWarMobilizationLevel) >= 0;
  var mobilizationLevel = currentMobilization;
  if (warCount > 0) {
    if (!wasAtWar) {
      preWarMobilizationLevel = currentMobilization;
      hasPreWarMobilization = true;
    }
    mobilizationLevel = Math.max(65, currentMobilization);
  } else {
    if (wasAtWar && hasPreWarMobilization) mobilizationLevel = Number(preWarMobilizationLevel);
    preWarMobilizationLevel = null;
    hasPreWarMobilization = false;
  }
  var multiplier = 1 + Math.min(0.10, warCount * 0.02);
  var campaignPatch = {
    activeWars: summary.activeWars,
    defensePartners: summary.defensePartners,
    economicPartners: summary.economicPartners,
    alliedWars: summary.alliedWars,
    preWarMobilizationLevel: warCount > 0 && hasPreWarMobilization ? preWarMobilizationLevel : null,
    lastDiplomaticEventId: eventId,
    lastDiplomaticEventType: event && event.type || null,
    processedEventIds: processed,
    updatedAt: Date.now()
  };
  var militaryPatch = {
    activeWarCount: warCount,
    mobilizationLevel: mobilizationLevel,
    alliedDefenseCommitments: summary.defensePartners,
    alliedWars: summary.alliedWars
  };
  var economyPatch = {
    activeWarCount: warCount,
    wartimeExpenseMultiplier: Math.round(multiplier * 1000000) / 1000000,
    economicPartnerCount: summary.economicPartners.length
  };
  var results = [
    manager.updateCountryDomain(countryId, "campaignState", campaignPatch, "campaign_bridge"),
    manager.updateCountryDomain(countryId, "military", militaryPatch, "campaign_bridge"),
    manager.updateCountryDomain(countryId, "economy", economyPatch, "campaign_bridge")
  ];
  var failed = results.filter(function (result) { return !result || !result.success; });
  return failed.length
    ? { success: false, countryId: countryId, reason: failed[0].reason || "campaign_sync_failed" }
    : { success: true, countryId: countryId, activeWarCount: warCount, wartimeExpenseMultiplier: multiplier,
        defensePartnerCount: summary.defensePartners.length, economicPartnerCount: summary.economicPartners.length };
}
function syncEvent(manager, event) {
  if (!manager || !event || !Array.isArray(event.countries)) return { success: false, reason: "invalid_campaign_event", results: [] };
  var results = [], ids = unique(event.countries);
  ids.forEach(function (countryId) { results.push(syncCountry(manager, countryId, event)); });
  return { success: results.every(function (result) { return result.success; }), results: results, eventId: event.eventId || null };
}
function attach() {
  var proto = ns.AIManager && ns.AIManager.prototype;
  if (!proto || proto._campaignBridgeAttached || typeof proto.createEvent !== "function") return;
  var originalSetRelationship = proto.setRelationship;
  proto.setRelationship = function (data) {
    var saved = originalSetRelationship.call(this, data);
    if (saved && data && data.countryA && data.countryB) {
      syncCountry(this, data.countryA, null);
      syncCountry(this, data.countryB, null);
    }
    return saved;
  };
  var originalCreateEvent = proto.createEvent;
  proto.createEvent = function (data) {
    var result = originalCreateEvent.call(this, data);
    var event = result && result.success ? result.event : null;
    if (event && ["economic_pact_signed","trade_agreement_signed","treaty_signed","treaty_cancelled",
      "treaty_violated","war_declared","war_ended","relationship_changed"].indexOf(event.type) !== -1) {
      result.campaignSync = syncEvent(this, event);
      if (!result.campaignSync.success && this.logger) {
        this.log("warning", "campaign_state_sync_partial", "A diplomatic event could not update every campaign domain.", {
          module: "campaign", eventId: event.eventId, eventType: event.type
        });
      }
    }
    return result;
  };
  proto.syncCampaignState = function (countryId) { return syncCountry(this, countryId, null); };
  proto._campaignBridgeAttached = true;
}
ns.CampaignStateBridge = { summarizeCountry: summarizeCountry, syncCountry: syncCountry, syncEvent: syncEvent, attach: attach };
attach();
}(typeof window !== "undefined" ? window : this));
