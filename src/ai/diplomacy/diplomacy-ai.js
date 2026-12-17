(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var proposalTypes = {
  economic_pact: true, trade_agreement: true, non_aggression: true, peace_pact: true,
  diplomatic_cooperation: true, mutual_defense: true, aid_agreement: true
};
function clamp(value, min, max, fallback) {
  value = Number(value);
  if (!isFinite(value)) value = fallback === undefined ? min : fallback;
  return Math.max(min, Math.min(max, value));
}
function pairKey(a, b) {
  if (!a || !b || a === b) throw new Error("two_distinct_country_ids_required");
  return [String(a), String(b)].sort().join("::");
}
function createRelationship(data) {
  data = data || {};
  var a = data.countryA, b = data.countryB;
  return {
    relationshipId: pairKey(a, b),
    countryA: [String(a), String(b)].sort()[0],
    countryB: [String(a), String(b)].sort()[1],
    relation: clamp(data.relation, -100, 100, 0),
    trust: clamp(data.trust, 0, 100, 50),
    tension: clamp(data.tension, 0, 100, 0),
    sharedTreaties: Array.isArray(data.sharedTreaties) ? data.sharedTreaties.slice(0) : [],
    status: data.status || "normal",
    conflictStatus: data.conflictStatus || "none",
    treaties: Array.isArray(data.treaties) ? data.treaties.slice(0) : [],
    violatedTreaties: Array.isArray(data.violatedTreaties) ? data.violatedTreaties.slice(0) : [],
    lastDiplomaticEvent: data.lastDiplomaticEvent || null,
    sanctions: Array.isArray(data.sanctions) ? data.sanctions.slice(0) : [],
    source: data.source || null,
    sourceDate: data.sourceDate || null,
    confidence: data.confidence || "unrated",
    notes: data.notes || null,
    isInitialBaseline: data.isInitialBaseline === true,
    updatedAt: data.updatedAt || Date.now()
  };
}
function RelationshipRegistry() {
  this.records = {};
}
RelationshipRegistry.prototype.set = function (data) {
  var record = createRelationship(data);
  this.records[record.relationshipId] = record;
  return ns.CountryProfile.clone(record);
};
RelationshipRegistry.prototype.get = function (countryA, countryB) {
  var key;
  try { key = pairKey(countryA, countryB); } catch (error) { return null; }
  var record = this.records[key];
  return record ? ns.CountryProfile.clone(record) : null;
};
function assessProposal(country, relationship, proposal) {
  country = country || {};
  relationship = relationship || {};
  proposal = proposal || {};
  var type = proposal.type;
  if (!proposalTypes[type]) return { status: "rejected", reason: "unsupported_proposal_type", score: 0 };
  if (proposal.ruleCompliant === false) return { status: "rejected", reason: "rule_violation", score: 0 };
  var profile = country.aiProfile || {};
  var personality = profile.personality || {};
  var diplomacy = country.diplomacy || {};
  var relation = clamp(relationship.relation, -100, 100, 0);
  var trust = clamp(relationship.trust, 0, 100, 50);
  var tension = clamp(relationship.tension, 0, 100, 0);
  var mutualBenefit = clamp(proposal.mutualBenefit, 0, 100, 50);
  var nationalBenefit = clamp(proposal.nationalBenefit, 0, 100, 50);
  var obligationCost = clamp(proposal.obligationCost, 0, 100, 0);
  var strategicRisk = clamp(proposal.strategicRisk, 0, 100, 25);
  var cooperation = clamp(personality.diplomaticCooperation, 0, 100, 50);
  var caution = clamp(personality.caution, 0, 100, 50);
  var riskTolerance = clamp(personality.riskTolerance, 0, 100, 50);
  var alignment = clamp(proposal.policyAlignment, 0, 100, 50);
  var score = mutualBenefit * 0.22 + nationalBenefit * 0.25 + (relation + 100) / 2 * 0.12 +
    trust * 0.12 + alignment * 0.12 + cooperation * 0.07 +
    (100 - tension) * 0.05 + (100 - obligationCost) * 0.025 +
    (100 - strategicRisk) * 0.025;
  score += (riskTolerance - caution) * (strategicRisk / 100) * 0.08;
  var threshold = 52 + (caution - cooperation) * 0.12;
  if (type === "mutual_defense") threshold += 7;
  if (type === "non_aggression") threshold -= 3;
  var activeGoals = profile.goals || [];
  if (activeGoals.some(function (goal) {
    return goal.status === "active" && goal.type === "diplomatic" && goal.priority >= 70;
  })) score += 3;
  var status = score >= threshold ? "recommended_accept" : score >= threshold - 12 ? "needs_review" : "recommended_reject";
  return {
    status: status,
    score: Math.round(clamp(score, 0, 100, 0) * 100) / 100,
    threshold: Math.round(threshold * 100) / 100,
    reason: status === "recommended_accept" ? "national_interest_and_conditions_support_proposal" :
      status === "needs_review" ? "proposal_has_mixed_benefits_and_costs" : "proposal_does_not_meet_current_national_interest",
    factors: {
      relationship: relation, trust: trust, tension: tension,
      mutualBenefit: mutualBenefit, nationalBenefit: nationalBenefit,
      obligationCost: obligationCost, strategicRisk: strategicRisk,
      policyAlignment: alignment
    }
  };
}
function handleRequest(request) {
  var payload = request && request.payload || {};
  if (payload.action === "on_event") {
    var event = payload.event || {};
    return { action: "on_event", received: true, module: "diplomacy", eventId: event.eventId || request.eventId || null, eventType: event.type || "unknown" };
  }
  if (!payload.country) throw new Error("country_data_required");
  if (payload.action === "evaluate_proposal") {
    return { action: payload.action, evaluation: assessProposal(payload.country, payload.relationship, payload.proposal) };
  }
  if (payload.action === "get_relationship") {
    return { action: payload.action, relationship: payload.relationship || null };
  }
  throw new Error("unsupported_diplomacy_action");
}
ns.DiplomacyAI = {
  proposalTypes: proposalTypes,
  createRelationship: createRelationship,
  RelationshipRegistry: RelationshipRegistry,
  assessProposal: assessProposal,
  handleRequest: handleRequest
};
}(typeof window !== "undefined" ? window : this));
