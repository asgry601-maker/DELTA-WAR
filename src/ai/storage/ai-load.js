(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function clone(value) {
  return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));
}
function getStorage(storage) {
  if (storage) return storage;
  try { return root.localStorage || null; } catch (error) { return null; }
}
function validObject(value) { return !!value && typeof value === "object" && !Array.isArray(value); }
function restore(manager, snapshot) {
  if (!validObject(snapshot) || snapshot.schemaVersion !== ns.AISave.version) {
    return { success: false, reason: "unsupported_or_invalid_save" };
  }
  var keys = ["countries", "relationships", "decisions", "events", "news", "resources", "dependencies", "queue"];
  for (var i = 0; i < keys.length; i += 1) {
    if (!validObject(snapshot[keys[i]])) return { success: false, reason: "save_missing_" + keys[i] };
  }
  if (!validObject(snapshot.countries) || !validObject(snapshot.decisions.records) ||
      !Array.isArray(snapshot.decisions.order) || !validObject(snapshot.events.records) ||
      !Array.isArray(snapshot.events.order) || !validObject(snapshot.news.records) ||
      !Array.isArray(snapshot.news.order) || !validObject(snapshot.resources.balances) ||
      !validObject(snapshot.resources.reservations) || !Array.isArray(snapshot.queue.items)) {
    return { success: false, reason: "save_structure_invalid" };
  }
  manager.countries.countries = clone(snapshot.countries);
  Object.keys(manager.countries.countries).forEach(function (countryId) {
    var country = manager.countries.countries[countryId];
    if (ns.CountryProfile && typeof ns.CountryProfile.migrate === "function") {
      var migrated = ns.CountryProfile.migrate(country);
      if (migrated) manager.countries.countries[countryId] = migrated;
    }
  });
  manager.playerCountryId = snapshot.playerCountryId || null;
  manager.relationships.records = clone(snapshot.relationships);
  manager.decisionHistory.records = clone(snapshot.decisions.records);
  manager.decisionHistory.order = snapshot.decisions.order.slice(0);
  manager.events.events = clone(snapshot.events.records);
  manager.events.order = snapshot.events.order.slice(0);
  manager.events.processedBy = clone(snapshot.events.processedBy || {});
  manager.news.items = clone(snapshot.news.records);
  manager.news.order = snapshot.news.order.slice(0);
  manager.core.resources.balances = clone(snapshot.resources.balances);
  manager.core.resources.reservations = clone(snapshot.resources.reservations);
  manager.core.dependencies.items = clone(snapshot.dependencies);
  manager.core.priority.queue = clone(snapshot.queue.items);
  manager.core.priority.sequence = Math.max(0, Number(snapshot.queue.sequence) || 0);
  manager.core.seen = clone(snapshot.seenRequests || {});
  manager.core.seenCount = Math.max(0, Number(snapshot.seenCount) || 0);
  manager.eventRequests = clone(snapshot.eventRequests || {});
  if (snapshot.mode === "light" || snapshot.mode === "balanced" || snapshot.mode === "fast") {
    manager.mode = snapshot.mode;
  }
  manager.batchSize = Math.max(1, Math.min(64, Number(snapshot.batchSize) || 8));
  if (validObject(snapshot.performance)) manager.performance = clone(snapshot.performance);
  var queued = {};
  manager.core.priority.queue.forEach(function (item) {
    if (item && item.request && item.request.eventId) queued[item.request.eventId + "::" + item.request.module] = true;
  });
  Object.keys(manager.events.events).forEach(function (eventId) {
    var event = manager.events.events[eventId];
    if (!event || !validObject(event.moduleStatus)) return;
    Object.keys(event.moduleStatus).forEach(function (moduleName) {
      var status = event.moduleStatus[moduleName];
      if (status && status.status === "processing" && !queued[eventId + "::" + moduleName]) {
        status.status = "failed";
        status.reason = "recovered_after_interrupted_processing";
      }
    });
    manager.events._refreshStatus(event);
  });
  return { success: true, savedAt: snapshot.savedAt || null, countries: Object.keys(manager.countries.countries).length,
    decisions: manager.decisionHistory.order.length, events: manager.events.order.length, news: manager.news.order.length };
}
function load(manager, options) {
  options = options || {};
  var storage = getStorage(options.storage);
  if (!storage || typeof storage.getItem !== "function") return { success: false, reason: "storage_unavailable" };
  try {
    var raw = storage.getItem(options.key || ns.AISave.defaultKey);
    if (!raw) return { success: false, reason: "save_not_found" };
    return restore(manager, JSON.parse(raw));
  } catch (error) {
    return { success: false, reason: "storage_read_or_parse_failed" };
  }
}
ns.AILoad = { load: load, restore: restore };
}(typeof window !== "undefined" ? window : this));
