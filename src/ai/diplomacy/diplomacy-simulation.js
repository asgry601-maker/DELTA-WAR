(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var DAY_MS = 24 * 60 * 60 * 1000;
function clone(value) { return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value)); }
function clamp(value, min, max) { value = Number(value); return isFinite(value) ? Math.max(min, Math.min(max, value)) : min; }
function isoOf(country) { return String(country && country.identity && country.identity.iso3 || "").toUpperCase(); }
function sharedOrganizationCount(a, b) {
  var aa = a && a.diplomacy && a.diplomacy.organizations || [];
  var bb = b && b.diplomacy && b.diplomacy.organizations || [];
  return aa.filter(function (x) {
    return x.status === "member" && bb.some(function (y) { return y.status === "member" && y.organizationId === x.organizationId; });
  }).length;
}
function relationshipFor(manager, a, b) {
  var record = manager.getRelationship(a.countryId, b.countryId);
  if (record) return record;
  return ns.DiplomacyAI.createRelationship({ countryA: a.countryId, countryB: b.countryId });
}
function activeTreaty(record, type) {
  return !!(record && (record.treaties || []).indexOf(type) !== -1);
}
function hasPending(country, otherId, type) {
  return (country && country.diplomacy && country.diplomacy.pendingProposals || []).some(function (p) {
    return p.fromCountryId === otherId && p.type === type && p.status === "pending";
  });
}
function powerScore(country, field) {
  var value = field === "economy"
    ? Number(country && country.economy && (country.economy.gdpUsdBillions || country.economy.initialEconomy && country.economy.initialEconomy.gdpUsdBillions))
    : Number(country && country.military && country.military.strength);
  if (!isFinite(value) || value <= 0) return 35;
  return clamp(35 + Math.log(value + 1) * 7, 0, 100);
}
function candidateScore(a, b, relationship) {
  var shared = sharedOrganizationCount(a, b);
  var relation = clamp(relationship.relation, -100, 100) + Math.min(45, shared * 15);
  var trust = clamp(relationship.trust, 0, 100);
  var economy = 100 - Math.abs(powerScore(a, "economy") - powerScore(b, "economy"));
  var military = 100 - Math.abs(powerScore(a, "military") - powerScore(b, "military"));
  return {
    score: Math.round((clamp(relation + 100, 0, 200) / 2 * 0.25 + trust * 0.15 + economy * 0.30 + military * 0.30) * 100) / 100,
    effectiveRelation: clamp(relation, -100, 100),
    sharedOrganizations: shared
  };
}
function proposalType(record, score) {
  if (score.effectiveRelation <= 30 || (record.conflictStatus && record.conflictStatus !== "none")) return null;
  if (!activeTreaty(record, "economic_pact")) return "economic_pact";
  if (!activeTreaty(record, "non_aggression")) return "non_aggression";
  if (!activeTreaty(record, "peace_pact")) return "peace_pact";
  if (!activeTreaty(record, "diplomatic_cooperation")) return "diplomatic_cooperation";
  if (!activeTreaty(record, "mutual_defense")) return "mutual_defense";
  return null;
}
function applyTreaty(manager, aId, bId, type, gameTime, source) {
  var record = manager.getRelationship(aId, bId) || ns.DiplomacyAI.createRelationship({ countryA: aId, countryB: bId });
  var treaties = (record.treaties || []).slice();
  if (treaties.indexOf(type) !== -1) return { success: false, reason: "treaty_already_active" };
  treaties.push(type);
  var shared = (record.sharedTreaties || []).slice();
  if (shared.indexOf(type) === -1) shared.push(type);
  record.treaties = treaties;
  record.sharedTreaties = shared;
  record.relation = clamp(Number(record.relation) + 5, -100, 100);
  record.trust = clamp(Number(record.trust) + 4, 0, 100);
  record.tension = clamp(Number(record.tension) - 3, 0, 100);
  record.status = record.relation >= 60 ? "friendly" : "cooperative";
  record.updatedAt = Date.now();
  manager.setRelationship(record);
  var eventType = type === "economic_pact" ? "economic_pact_signed" : type === "trade_agreement" ? "trade_agreement_signed" : "treaty_signed";
  manager.createEvent({
    type: eventType, gameTime: gameTime || null, countries: [aId, bId], importance: "high",
    data: { treatyType: type, countryNames: [manager.getCountry(aId).identity.name, manager.getCountry(bId).identity.name],
      newsTitle: type.replace(/_/g, " ") + " signed", newsSummary: "A " + type.replace(/_/g, " ") + " is now active between the participating countries." }
  });
  return { success: true, treaty: type, relationship: manager.getRelationship(aId, bId), source: source || "diplomacy_ai" };
}
function queuePlayerProposal(manager, proposer, target, type, score, gameTime) {
  var targetCopy = manager.getCountry(target.countryId), diplomacy = targetCopy.diplomacy || {};
  var proposals = (diplomacy.pendingProposals || []).slice();
  if (hasPending(targetCopy, proposer.countryId, type)) return { success: false, reason: "proposal_already_pending" };
  var id = ns.MessageFormat.makeId("proposal");
  var proposal = {
    proposalId: id, fromCountryId: proposer.countryId, fromCountryName: proposer.identity.name,
    toCountryId: target.countryId, type: type, score: score.score,
    effectiveRelation: score.effectiveRelation, sharedOrganizations: score.sharedOrganizations,
    status: "pending", createdAt: Date.now(), gameTime: gameTime || null,
    summary: proposer.identity.name + " proposes a " + type.replace(/_/g, " ") + "."
  };
  proposals.unshift(proposal);
  if (proposals.length > 50) proposals = proposals.slice(0, 50);
  manager.updateCountryDomain(target.countryId, "diplomacy", { pendingProposals: proposals }, "diplomacy");
  manager.createEvent({
    type: "diplomatic_proposal_received", gameTime: gameTime || null,
    countries: [target.countryId, proposer.countryId], importance: "high",
    data: { proposalId: id, treatyType: type, countryNames: [proposer.identity.name, target.identity.name],
      newsTitle: "Diplomatic proposal received", newsSummary: proposer.identity.name + " has sent a " + type.replace(/_/g, " ") + " proposal to " + target.identity.name + "." }
  });
  return { success: true, proposal: proposal };
}
function runRoutine(manager, country, gameTime) {
  var ids = manager.listCountryIds(), best = null, bestScore = -1;
  ids.forEach(function (otherId) {
    if (otherId === country.countryId) return;
    var other = manager.getCountry(otherId);
    if (!other) return;
    var record = relationshipFor(manager, country, other);
    var score = candidateScore(country, other, record);
    var type = proposalType(record, score);
    if (!type || score.effectiveRelation <= 30 || hasPending(other, country.countryId, type)) return;
    if (activeTreaty(record, type)) return;
    var composite = score.score + (score.effectiveRelation * 0.08) + (score.sharedOrganizations * 2);
    if (composite > bestScore) { bestScore = composite; best = { other: other, relationship: record, score: score, type: type }; }
  });
  if (!best) return { status: "no_action" };
  var playerId = manager.playerCountryId || null;
  if (playerId && best.other.countryId === playerId && country.countryId !== playerId) {
    return queuePlayerProposal(manager, country, best.other, best.type, best.score, gameTime);
  }
  if (best.score.score >= 68 && best.score.effectiveRelation > 30 && best.relationship.trust >= 55) {
    return applyTreaty(manager, country.countryId, best.other.countryId, best.type, gameTime, "ai_to_ai");
  }
  return { status: "no_action", reason: "ai_to_ai_threshold_not_met" };
}
function runCycle(manager, gameTime) {
  if (!manager) return { success: false, reason: "manager_unavailable", processed: 0, actions: [] };
  var now = Date.parse(gameTime || "");
  if (!isFinite(now)) now = Date.now();
  var ids = manager.listCountryIds(), processed = 0, actions = [], playerId = manager.playerCountryId || null;
  ids.forEach(function (id) {
    var country = manager.getCountry(id);
    if (!country) return;
    var diplomacy = country.diplomacy || {}, last = Date.parse(diplomacy.aiLastRoutineAt || "");
    if (isFinite(last) && now - last < DAY_MS) return;
    var patch = { aiLastRoutineAt: new Date(now).toISOString(), aiLastRoutineVersion: 1 };
    manager.updateCountryDomain(id, "diplomacy", patch, "diplomacy");
    processed += 1;
    if (playerId && id === playerId) return;
    var result = runRoutine(manager, country, gameTime);
    if (result && result.success) actions.push(result);
  });
  manager.saveAI();
  return { success: true, processed: processed, actions: actions, gameTime: gameTime || null };
}
function respond(manager, playerId, proposalId, accept, gameTime) {
  var player = manager.getCountry(playerId);
  if (!player) return { success: false, reason: "player_country_not_found" };
  var diplomacy = player.diplomacy || {}, proposals = (diplomacy.pendingProposals || []).slice();
  var index = proposals.findIndex(function (p) { return p.proposalId === proposalId && p.status === "pending"; });
  if (index < 0) return { success: false, reason: "proposal_not_found_or_closed" };
  var proposal = proposals[index], result;
  if (accept) {
    result = applyTreaty(manager, playerId, proposal.fromCountryId, proposal.type, gameTime, "player_accepted");
    if (!result.success) return result;
    proposal.status = "accepted";
  } else {
    proposal.status = "rejected";
    var record = manager.getRelationship(playerId, proposal.fromCountryId) || ns.DiplomacyAI.createRelationship({ countryA: playerId, countryB: proposal.fromCountryId });
    record.relation = clamp(Number(record.relation) - 2, -100, 100);
    record.trust = clamp(Number(record.trust) - 1, 0, 100);
    manager.setRelationship(record);
    manager.createEvent({ type: "relationship_changed", gameTime: gameTime || null, countries: [playerId, proposal.fromCountryId], importance: "normal",
      data: { countryNames: [player.identity.name, proposal.fromCountryName], newsTitle: "Diplomatic proposal declined",
        newsSummary: player.identity.name + " declined a diplomatic proposal from " + proposal.fromCountryName + "." } });
  }
  proposal.respondedAt = Date.now();
  proposals[index] = proposal;
  manager.updateCountryDomain(playerId, "diplomacy", { pendingProposals: proposals }, "diplomacy");
  manager.saveAI();
  return { success: true, accepted: !!accept, proposal: clone(proposal), treatyResult: result || null };
}

function cancelTreaty(manager, aId, bId, type, gameTime) {
  var record = manager.getRelationship(aId, bId);
  if (!record || !activeTreaty(record, type)) return { success: false, reason: "active_treaty_not_found" };
  if (type === "peace_pact" && Number(record.relation) > -30) return { success: false, reason: "peace_pact_break_requires_relations_at_or_below_minus_30" };
  record.treaties = (record.treaties || []).filter(function (x) { return x !== type; });
  record.sharedTreaties = (record.sharedTreaties || []).filter(function (x) { return x !== type; });
  if (type === "economic_pact" || type === "mutual_defense") {
    record.relation = clamp(Number(record.relation) - 10, -100, 100);
    record.trust = clamp(Number(record.trust) - 5, 0, 100);
    record.status = "strained";
  }
  record.updatedAt = Date.now();
  manager.setRelationship(record);
  var a = manager.getCountry(aId), b = manager.getCountry(bId);
  manager.createEvent({ type: "treaty_cancelled", gameTime: gameTime || null, countries: [aId, bId], importance: "high",
    data: { treatyType: type, countryNames: [a && a.identity.name, b && b.identity.name],
      newsTitle: "Diplomatic treaty cancelled", newsSummary: type.replace(/_/g, " ") + " between " + (a && a.identity.name || aId) + " and " + (b && b.identity.name || bId) + " has been cancelled." } });
  manager.saveAI();
  return { success: true, treaty: type, relationship: manager.getRelationship(aId, bId) };
}

function countEconomicPacts(manager, countryId) {
  var count = 0, records = manager && manager.relationships && manager.relationships.records || {};
  Object.keys(records).forEach(function (key) {
    var record = records[key];
    if (record && (record.countryA === countryId || record.countryB === countryId) && activeTreaty(record, "economic_pact")) count += 1;
  });
  return count;
}
function growthBonus(manager, countryId) { return Math.min(0.5, countEconomicPacts(manager, countryId) * 0.1); }

function immediateReaction(manager, event) {
  if (!event || !Array.isArray(event.countries) || event.countries.length < 2) return { success: false, reason: "bilateral_event_required" };
  var aId = event.countries[0], bId = event.countries[1];
  if (!aId || !bId || aId === bId) return { success: false, reason: "distinct_countries_required" };
  var record = manager.getRelationship(aId, bId) || ns.DiplomacyAI.createRelationship({ countryA: aId, countryB: bId });
  var data = event.data || {}, type = event.type;
  if (type === "treaty_violated") {
    record.relation = clamp(Number(record.relation) - 15, -100, 100);
    record.trust = clamp(Number(record.trust) - 12, 0, 100);
    record.tension = clamp(Number(record.tension) + 18, 0, 100);
    if (data.treatyType && record.violatedTreaties.indexOf(data.treatyType) === -1) record.violatedTreaties.push(data.treatyType);
    record.status = "strained";
    record.lastDiplomaticEvent = "treaty_violated";
  } else if (type === "war_declared") {
    record.relation = -100; record.trust = 0; record.tension = 100;
    record.conflictStatus = "active_war"; record.status = "hostile";
    record.treaties = (record.treaties || []).filter(function (x) { return x !== "non_aggression" && x !== "peace_pact"; });
    record.sharedTreaties = (record.sharedTreaties || []).filter(function (x) { return x !== "non_aggression" && x !== "peace_pact"; });
    record.lastDiplomaticEvent = "war_declared";
  } else if (type === "war_ended") {
    record.conflictStatus = "none";
    record.tension = clamp(Number(record.tension) - 25, 0, 100);
    record.relation = clamp(Math.max(-30, Number(record.relation)), -100, 100);
    record.lastDiplomaticEvent = "war_ended";
  } else if (type === "relationship_changed" && isFinite(Number(data.delta))) {
    record.relation = clamp(Number(record.relation) + Number(data.delta), -100, 100);
    record.lastDiplomaticEvent = "relationship_changed";
  } else {
    return { success: false, reason: "event_does_not_change_bilateral_diplomacy" };
  }
  record.updatedAt = Date.now();
  manager.setRelationship(record);
  if (type === "relationship_changed") {
    [aId, bId].forEach(function (id) {
      var country = manager.getCountry(id);
      if (country && id !== manager.playerCountryId) runRoutine(manager, country, event.gameTime);
    });
  }
  manager.saveAI();
  return { success: true, type: type, relationship: manager.getRelationship(aId, bId) };
}

function changeRelationsSilently(manager, aId, bId, delta) {
  if (!manager || !manager.getCountry(aId) || !manager.getCountry(bId) || aId === bId) return { success: false, reason: "distinct_countries_required" };
  delta = Number(delta);
  if (delta !== 1 && delta !== -1) return { success: false, reason: "relation_change_must_be_plus_or_minus_one" };
  var record = manager.getRelationship(aId, bId) || ns.DiplomacyAI.createRelationship({ countryA: aId, countryB: bId });
  record.relation = clamp(Number(record.relation) + delta, -100, 100);
  record.lastDiplomaticEvent = "relationship_changed";
  record.updatedAt = new Date().toISOString();
  manager.setRelationship(record);
  return { success: true, relationship: manager.getRelationship(aId, bId) };
}
function changeRelations(manager, aId, bId, delta, gameTime) {
  if (!manager || !manager.getCountry(aId) || !manager.getCountry(bId) || aId === bId) return { success: false, reason: "distinct_countries_required" };
  delta = Number(delta);
  if (delta !== 1 && delta !== -1) return { success: false, reason: "relation_change_must_be_plus_or_minus_one" };
  var a = manager.getCountry(aId), b = manager.getCountry(bId);
  var event = manager.createEvent({
    type: "relationship_changed", gameTime: gameTime || null, countries: [aId, bId], importance: "normal",
    data: { delta: delta, countryNames: [a.identity.name, b.identity.name],
      newsTitle: delta > 0 ? "Relations improved" : "Relations deteriorated",
      newsSummary: "Bilateral relations between " + a.identity.name + " and " + b.identity.name + " changed by " + (delta > 0 ? "+1" : "-1") + "." }
  });
  return event && event.success ? { success: true, relationship: manager.getRelationship(aId, bId), event: event.event } : { success: false, reason: event && event.reason || "relationship_event_failed" };
}
function proposeTreaty(manager, fromId, toId, type, gameTime) {
  var supported = ["economic_pact", "mutual_defense", "peace_pact", "non_aggression", "diplomatic_cooperation", "trade_agreement", "aid_agreement"];
  if (!manager || !manager.getCountry(fromId) || !manager.getCountry(toId) || fromId === toId) return { success: false, reason: "distinct_countries_required" };
  if (supported.indexOf(type) === -1) return { success: false, reason: "unsupported_treaty_type" };
  var from = manager.getCountry(fromId), to = manager.getCountry(toId);
  var record = manager.getRelationship(fromId, toId) || ns.DiplomacyAI.createRelationship({ countryA: fromId, countryB: toId });
  if ((type === "economic_pact" || type === "mutual_defense" || type === "peace_pact") && Number(record.relation) <= 30) return { success: false, reason: "relations_must_exceed_30" };
  if (type === "peace_pact" && record.conflictStatus === "active_war") return { success: false, reason: "peace_pact_unavailable_during_war" };
  if (type === "non_aggression" && record.conflictStatus === "active_war") return { success: false, reason: "non_aggression_unavailable_during_war" };
  if (activeTreaty(record, type)) return { success: false, reason: "treaty_already_active" };
  manager.setRelationship(record);
  var evaluation = ns.DiplomacyAI.assessProposal(to, record, {
    type: type, mutualBenefit: 85, nationalBenefit: 85, policyAlignment: 80,
    obligationCost: type === "mutual_defense" ? 35 : 10, strategicRisk: type === "mutual_defense" ? 25 : 10
  });
  if (evaluation.status === "recommended_accept") {
    var applied = applyTreaty(manager, fromId, toId, type, gameTime, "player_offer_accepted_by_ai");
    return applied.success ? { success: true, accepted: true, evaluation: evaluation, treatyResult: applied } : applied;
  }
  var event = manager.createEvent({
    type: "diplomatic_proposal_rejected", gameTime: gameTime || null, countries: [fromId, toId], importance: "normal",
    data: { countryNames: [from.identity.name, to.identity.name], treatyType: type,
      newsTitle: "Diplomatic offer declined", newsSummary: to.identity.name + " declined the " + type.replace(/_/g, " ") + " proposed by " + from.identity.name + "." }
  });
  return { success: true, accepted: false, evaluation: evaluation, event: event && event.event || null, reason: "ai_declined_proposal" };
}
function declareWar(manager, fromId, toId, gameTime) {
  if (!manager || !manager.getCountry(fromId) || !manager.getCountry(toId) || fromId === toId) return { success: false, reason: "distinct_countries_required" };
  var record = manager.getRelationship(fromId, toId) || ns.DiplomacyAI.createRelationship({ countryA: fromId, countryB: toId });
  if (Number(record.relation) >= -30) return { success: false, reason: "relations_must_be_below_minus_30" };
  if (activeTreaty(record, "peace_pact")) return { success: false, reason: "active_peace_pact_blocks_war" };
  if (record.conflictStatus === "active_war") return { success: false, reason: "war_already_active" };
  var from = manager.getCountry(fromId), to = manager.getCountry(toId);
  var event = manager.createEvent({
    type: "war_declared", gameTime: gameTime || null, countries: [fromId, toId], importance: "critical",
    data: { countryNames: [from.identity.name, to.identity.name],
      newsTitle: "War declared", newsSummary: from.identity.name + " has declared war on " + to.identity.name + "." }
  });
  return event && event.success ? { success: true, event: event.event, relationship: manager.getRelationship(fromId, toId) } : { success: false, reason: event && event.reason || "war_declaration_failed" };
}
function endWar(manager, aId, bId, gameTime) {
  var record = manager && manager.getRelationship(aId, bId);
  if (!record || record.conflictStatus !== "active_war") return { success: false, reason: "active_war_not_found" };
  var a = manager.getCountry(aId), b = manager.getCountry(bId);
  var event = manager.createEvent({
    type: "war_ended", gameTime: gameTime || null, countries: [aId, bId], importance: "high",
    data: { countryNames: [a && a.identity.name, b && b.identity.name],
      newsTitle: "Ceasefire reached", newsSummary: "Hostilities between " + (a && a.identity.name || aId) + " and " + (b && b.identity.name || bId) + " have ended in a ceasefire." }
  });
  return event && event.success ? { success: true, relationship: manager.getRelationship(aId, bId), event: event.event } : { success: false, reason: event && event.reason || "ceasefire_failed" };
}
function attach() {
  var proto = ns.AIManager && ns.AIManager.prototype;
  if (!proto || proto.runDiplomacyCycle) return;
  proto.runDiplomacyCycle = function (gameTime) { return runCycle(this, gameTime); };
  proto.respondToDiplomaticProposal = function (playerId, proposalId, accept, gameTime) { return respond(this, playerId, proposalId, accept, gameTime); };
  proto.getEconomicPactCount = function (countryId) { return countEconomicPacts(this, countryId); };
  proto.cancelDiplomaticTreaty = function (aId, bId, type, gameTime) { return cancelTreaty(this, aId, bId, type, gameTime); };
  proto.getEconomicPactGrowthBonus = function (countryId) { return growthBonus(this, countryId); };
  proto.reactToDiplomacyEvent = function (event) { return immediateReaction(this, event); };
  proto.changeDiplomaticRelations = function (aId, bId, delta, gameTime) { return changeRelations(this, aId, bId, delta, gameTime); };
  proto.changeDiplomaticRelationsSilently = function (aId, bId, delta) { return changeRelationsSilently(this, aId, bId, delta); };
  proto.proposeDiplomaticTreaty = function (fromId, toId, type, gameTime) { return proposeTreaty(this, fromId, toId, type, gameTime); };
  proto.declareDiplomaticWar = function (fromId, toId, gameTime) { return declareWar(this, fromId, toId, gameTime); };
  proto.requestCeasefire = function (aId, bId, gameTime) { return endWar(this, aId, bId, gameTime); };
  var originalCreateEvent = proto.createEvent;
  proto.createEvent = function (data) {
    var result = originalCreateEvent.call(this, data);
    if (result && result.success && data && ["treaty_violated","war_declared","war_ended","relationship_changed"].indexOf(data.type) !== -1) {
      result.diplomacyReaction = immediateReaction(this, result.event);
    }
    return result;
  };
}
ns.DiplomacySimulation = { runCycle: runCycle, respond: respond, cancelTreaty: cancelTreaty, countEconomicPacts: countEconomicPacts, growthBonus: growthBonus, applyTreaty: applyTreaty, changeRelations: changeRelations, proposeTreaty: proposeTreaty, declareWar: declareWar, endWar: endWar };
attach();
}(typeof window !== "undefined" ? window : this));
