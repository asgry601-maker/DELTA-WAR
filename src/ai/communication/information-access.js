(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var levels = { public: 0, limited: 1, confidential: 2 };
function canAccess(record, viewer) {
  if (!record) return false;
  var level = levels[record.level] === undefined ? levels.confidential : levels[record.level];
  if (viewer && viewer.countryId && viewer.countryId === record.ownerCountryId) return true;
  if (level === levels.public) return true;
  if (level === levels.limited) return !!(viewer && viewer.authorized === true);
  return !!(viewer && viewer.authorized === true && viewer.hasConfidentialAccess === true);
}
function filter(records, viewer) {
  return (records || []).filter(function (record) { return canAccess(record, viewer); });
}
ns.InformationAccess = { canAccess: canAccess, filter: filter, levels: levels };
}(typeof window !== "undefined" ? window : this));