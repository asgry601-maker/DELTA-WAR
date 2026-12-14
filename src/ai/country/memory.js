(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var categories = { diplomatic: true, economic: true, military: true, strategic: true };
function createRecord(data) {
  data = data || {};
  if (!categories[data.category]) throw new Error("Unknown memory category.");
  return {
    memoryId: data.memoryId || ns.MessageFormat.makeId("memory"),
    category: data.category,
    eventId: data.eventId || null,
    summary: data.summary || "",
    importance: Math.max(0, Math.min(100, Number(data.importance) || 0)),
    impact: data.impact || "neutral",
    decisionImpact: data.decisionImpact || null,
    createdAt: data.createdAt || Date.now(),
    permanent: data.permanent === true
  };
}
function retain(records, record, routineLimit) {
  var list = (records || []).slice(0), limit = Math.max(10, Number(routineLimit) || 100);
  list.push(record);
  var routine = list.filter(function (item) { return !item.permanent && item.importance < 50; });
  while (routine.length > limit) {
    var oldest = routine.shift();
    var index = list.indexOf(oldest);
    if (index >= 0) list.splice(index, 1);
  }
  return list;
}
ns.Memory = { createRecord: createRecord, retain: retain, categories: categories };
}(typeof window !== "undefined" ? window : this));