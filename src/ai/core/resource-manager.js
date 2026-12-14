(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function ResourceManager() {
  this.balances = {};
  this.reservations = {};
}
ResourceManager.prototype.setBalance = function (countryId, amount) {
  amount = Number(amount);
  if (!countryId || !isFinite(amount) || amount < 0) throw new Error("A valid country and non-negative balance are required.");
  this.balances[countryId] = amount;
};
ResourceManager.prototype.getReserved = function (countryId) {
  var total = 0, id, item;
  for (id in this.reservations) {
    if (Object.prototype.hasOwnProperty.call(this.reservations, id)) {
      item = this.reservations[id];
      if (item.countryId === countryId && item.status === "reserved") total += item.amount;
    }
  }
  return total;
};
ResourceManager.prototype.getAvailable = function (countryId) {
  return Math.max(0, (this.balances[countryId] || 0) - this.getReserved(countryId));
};
ResourceManager.prototype.reserve = function (decisionId, countryId, amount) {
  amount = Number(amount);
  if (!decisionId || !countryId || !isFinite(amount) || amount < 0) return { success: false, reason: "invalid_reservation" };
  if (this.reservations[decisionId]) {
    var existing = this.reservations[decisionId];
    return { success: existing.countryId === countryId && existing.amount === amount && existing.status === "reserved", reason: "duplicate_reservation" };
  }
  if (this.getAvailable(countryId) < amount) return { success: false, reason: "insufficient_resources" };
  this.reservations[decisionId] = { countryId: countryId, amount: amount, status: "reserved", createdAt: Date.now() };
  return { success: true, available: this.getAvailable(countryId) };
};
ResourceManager.prototype.release = function (decisionId) {
  var item = this.reservations[decisionId];
  if (!item || item.status !== "reserved") return false;
  item.status = "released";
  return true;
};
ResourceManager.prototype.commit = function (decisionId) {
  var item = this.reservations[decisionId];
  if (!item || item.status !== "reserved") return { success: false, reason: "reservation_not_active" };
  if ((this.balances[item.countryId] || 0) < item.amount) return { success: false, reason: "balance_changed" };
  this.balances[item.countryId] -= item.amount;
  item.status = "committed";
  item.committedAt = Date.now();
  return { success: true, balance: this.balances[item.countryId] };
};
ns.ResourceManager = ResourceManager;
}(typeof window !== "undefined" ? window : this));