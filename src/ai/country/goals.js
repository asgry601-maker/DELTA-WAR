(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var validStatus = { active: true, completed: true, retired: true, replaced: true };
function createGoal(data) {
  data = data || {};
  return {
    goalId: data.goalId || ns.MessageFormat.makeId("goal"),
    type: data.type || "general",
    description: data.description || "",
    priority: Math.max(0, Math.min(100, Number(data.priority) || 50)),
    progress: Math.max(0, Math.min(100, Number(data.progress) || 0)),
    createdAt: data.createdAt || Date.now(),
    reviewAt: data.reviewAt || null,
    status: validStatus[data.status] ? data.status : "active",
    horizon: data.horizon === "long" ? "long" : "short"
  };
}
function updateGoal(goal, changes) {
  if (!goal || !goal.goalId) throw new Error("A valid goal is required.");
  changes = changes || {};
  var updated = {}, key;
  for (key in goal) if (Object.prototype.hasOwnProperty.call(goal, key)) updated[key] = goal[key];
  if (changes.priority !== undefined) updated.priority = Math.max(0, Math.min(100, Number(changes.priority) || 0));
  if (changes.progress !== undefined) updated.progress = Math.max(0, Math.min(100, Number(changes.progress) || 0));
  if (changes.description !== undefined) updated.description = String(changes.description);
  if (changes.reviewAt !== undefined) updated.reviewAt = changes.reviewAt;
  if (validStatus[changes.status]) updated.status = changes.status;
  return updated;
}
ns.Goals = { create: createGoal, update: updateGoal };
}(typeof window !== "undefined" ? window : this));