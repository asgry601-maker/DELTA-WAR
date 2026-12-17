(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var VERSION = 1;
var DEFAULT_KEY = "delta-war-ai-save-v1";
function clone(value) {
  return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));
}
function getStorage(storage) {
  if (storage) return storage;
  try { return root.localStorage || null; } catch (error) { return null; }
}
function capture(manager) {
  var core = manager.core;
  return {
    schemaVersion: VERSION,
    savedAt: Date.now(),
    mode: manager.mode,
    playerCountryId: manager.playerCountryId || null,
    batchSize: manager.batchSize,
    performance: clone(manager.performance),
    countries: clone(manager.countries.countries),
    relationships: clone(manager.relationships.records),
    decisions: { records: clone(manager.decisionHistory.records), order: clone(manager.decisionHistory.order) },
    events: { records: clone(manager.events.events), order: clone(manager.events.order), processedBy: clone(manager.events.processedBy) },
    news: { records: clone(manager.news.items), order: clone(manager.news.order) },
    resources: { balances: clone(core.resources.balances), reservations: clone(core.resources.reservations) },
    dependencies: clone(core.dependencies.items),
    queue: { items: clone(core.priority.queue), sequence: core.priority.sequence },
    seenRequests: clone(core.seen),
    seenCount: core.seenCount,
    eventRequests: clone(manager.eventRequests)
  };
}
function save(manager, options) {
  options = options || {};
  var storage = getStorage(options.storage);
  if (!storage || typeof storage.setItem !== "function") return { success: false, reason: "storage_unavailable" };
  var key = options.key || DEFAULT_KEY;
  try {
    var payload = JSON.stringify(capture(manager));
    storage.setItem(key, payload);
    return { success: true, key: key, bytes: payload.length, savedAt: Date.now() };
  } catch (error) {
    return { success: false, reason: error && error.name === "QuotaExceededError" ? "storage_quota_exceeded" : "storage_write_failed" };
  }
}
ns.AISave = { capture: capture, save: save, version: VERSION, defaultKey: DEFAULT_KEY };
}(typeof window !== "undefined" ? window : this));
