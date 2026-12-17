(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var templates = {
  diplomatic_proposal_received: {
    category: "diplomacy",
    title: "Diplomatic proposal received",
    summary: "A country has submitted a diplomatic proposal for review."
  },
  treaty_signed: {
    category: "diplomacy",
    title: "Diplomatic treaty signed",
    summary: "A bilateral diplomatic treaty has entered into force."
  },
  treaty_cancelled: {
    category: "diplomacy",
    title: "Diplomatic treaty cancelled",
    summary: "A bilateral treaty has been cancelled and country relations may have changed."
  },
  treaty_violated: {
    category: "diplomacy",
    title: "Treaty violation reported",
    summary: "A reported treaty violation has changed bilateral relations."
  },
  economic_pact_signed: {
    category: "diplomacy",
    title: "Economic pact signed",
    summary: "A new economic pact has been signed between the participating countries."
  },
  trade_agreement_signed: {
    category: "economy",
    title: "Trade agreement signed",
    summary: "A new trade agreement has been recorded between the participating countries."
  },
  war_declared: {
    category: "war",
    title: "War declared",
    summary: "A declaration of war has been recorded. Diplomatic and military systems have been notified."
  },
  war_ended: {
    category: "war",
    title: "War has ended",
    summary: "The end of a war has been recorded. Related country systems have been notified."
  },
  economic_crisis: {
    category: "economy",
    title: "Economic crisis reported",
    summary: "An economic crisis event has been recorded for the affected country."
  },
  relationship_changed: {
    category: "diplomacy",
    title: "Diplomatic relations changed",
    summary: "A change in bilateral relations has been recorded."
  },
  budget_changed: {
    category: "economy",
    title: "National budget updated",
    summary: "A national budget change has been recorded."
  },
  military_readiness_changed: {
    category: "war",
    title: "Military readiness updated",
    summary: "A change in military readiness has been recorded."
  }
};
function clone(value) {
  return value === undefined || value === null ? value : JSON.parse(JSON.stringify(value));
}
function safeText(value, fallback) {
  if (typeof value !== "string") return fallback;
  value = value.replace(/[<>]/g, "").trim();
  return value ? value.slice(0, 240) : fallback;
}
function NewsEngine(options) {
  options = options || {};
  this.items = {};
  this.order = [];
  this.maxItems = Math.max(100, Number(options.maxItems) || 3000);
}
NewsEngine.prototype.createFromEvent = function (event) {
  if (!event || !event.eventId || event.source !== "game") {
    return { success: false, reason: "news_requires_game_event" };
  }
  var template = templates[event.type];
  if (!template) return { success: false, reason: "event_type_not_newsworthy" };
  var newsId = "news:" + String(event.eventId) + ":" + template.category;
  if (this.items[newsId]) {
    return { success: false, reason: "duplicate_news", item: clone(this.items[newsId]) };
  }
  var data = event.data || {};
  var item = {
    newsId: newsId,
    eventId: event.eventId,
    category: template.category,
    title: safeText(data.newsTitle, template.title),
    summary: safeText(data.newsSummary, template.summary),
    countries: Array.isArray(event.countries) ? event.countries.slice(0) : [],
    countryNames: Array.isArray(data.countryNames) ? data.countryNames.slice(0, 8) : [],
    gameTime: event.gameTime || null,
    importance: Number(event.importance) || 40,
    source: "game_event",
    read: false,
    createdAt: Date.now()
  };
  this.items[newsId] = item;
  this.order.unshift(newsId);
  this._trim();
  return { success: true, item: clone(item) };
};
NewsEngine.prototype.get = function (newsId) {
  return this.items[newsId] ? clone(this.items[newsId]) : null;
};
NewsEngine.prototype.list = function (filters) {
  filters = filters || {};
  var self = this;
  return this.order.map(function (id) { return self.items[id]; }).filter(function (item) {
    if (!item) return false;
    if (filters.category && item.category !== filters.category) return false;
    if (filters.countryId && item.countries.indexOf(filters.countryId) < 0) return false;
    if (filters.unreadOnly && item.read) return false;
    if (filters.eventId && item.eventId !== filters.eventId) return false;
    return true;
  }).map(clone);
};
NewsEngine.prototype.listForEvent = function (eventId) {
  return this.list({ eventId: eventId });
};
NewsEngine.prototype.markRead = function (newsId) {
  var item = this.items[newsId];
  if (!item) return { success: false, reason: "news_not_found" };
  item.read = true;
  item.readAt = Date.now();
  return { success: true, item: clone(item) };
};
NewsEngine.prototype.markAllRead = function (category) {
  var count = 0, self = this;
  this.order.forEach(function (id) {
    var item = self.items[id];
    if (item && !item.read && (!category || item.category === category)) {
      item.read = true;
      item.readAt = Date.now();
      count += 1;
    }
  });
  return { success: true, updated: count };
};
NewsEngine.prototype.getUnreadCounts = function () {
  var counts = { diplomacy: 0, economy: 0, war: 0, total: 0 };
  var self = this;
  this.order.forEach(function (id) {
    var item = self.items[id];
    if (item && !item.read) {
      counts[item.category] += 1;
      counts.total += 1;
    }
  });
  return counts;
};
NewsEngine.prototype._trim = function () {
  while (this.order.length > this.maxItems) {
    var id = this.order.pop();
    delete this.items[id];
  }
};
ns.NewsEngine = NewsEngine;
ns.NewsCategories = ["diplomacy", "economy", "war"];
}(typeof window !== "undefined" ? window : this));
