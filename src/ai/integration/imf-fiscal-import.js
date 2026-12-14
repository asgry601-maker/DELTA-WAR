(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var DEFAULT_YEAR = 2025;
var INDICATORS = { gdp: "NGDPD", revenue: "GGR_NGDP", expenditure: "GGX_NGDP" };
function splitLine(line, delimiter) {
  var out = [], value = "", quoted = false, i, ch;
  for (i = 0; i < line.length; i += 1) {
    ch = line.charAt(i);
    if (ch === '"') {
      if (quoted && line.charAt(i + 1) === '"') { value += '"'; i += 1; }
      else quoted = !quoted;
    } else if (ch === delimiter && !quoted) {
      out.push(value); value = "";
    } else value += ch;
  }
  out.push(value);
  return out;
}
function parseTable(raw) {
  var first = String(raw || "").split(/\r?\n/, 1)[0] || "";
  var delimiter = (first.split("\t").length > first.split(",").length) ? "\t" : ",";
  var lines = String(raw || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  var headers = splitLine(lines.shift() || "", delimiter).map(function (v) { return v.trim().replace(/^"|"$/g, ""); });
  var rows = [];
  lines.forEach(function (line) {
    if (!line.trim()) return;
    var values = splitLine(line, delimiter), row = {};
    headers.forEach(function (header, i) { row[header] = (values[i] === undefined ? "" : values[i]).trim(); });
    rows.push(row);
  });
  return { headers: headers, rows: rows };
}
function findHeader(headers, names) {
  var normalized = headers.map(function (h) { return h.toLowerCase().replace(/[^a-z0-9]/g, ""); });
  for (var i = 0; i < names.length; i += 1) {
    var index = normalized.indexOf(names[i].toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (index !== -1) return headers[index];
  }
  return null;
}
function numeric(value) {
  if (value === undefined || value === null || value === "" || value === "n/a" || value === "--") return null;
  var result = Number(String(value).replace(/,/g, ""));
  return isFinite(result) ? result : null;
}
function importData(manager, raw, year, options) {
  options = options || {};
  year = Number(year) || DEFAULT_YEAR;
  if (!manager || !manager.countries || !raw) return { success: false, reason: "invalid_import_input" };
  var table = parseTable(raw), headers = table.headers;
  var countryHeader = findHeader(headers, ["ISO", "ISO3", "ISO_A3"]);
  var indicatorHeader = findHeader(headers, ["WEO Subject Code", "Indicator Code", "Subject Code"]);
  var estimatesHeader = findHeader(headers, ["Estimates Start After"]);
  var yearHeader = findHeader(headers, [String(year)]);
  if (!countryHeader || !indicatorHeader || !yearHeader) {
    return { success: false, reason: "unrecognized_imf_weo_csv", required: ["ISO", "WEO Subject Code", String(year)] };
  }
  var grouped = {};
  table.rows.forEach(function (row) {
    var iso = String(row[countryHeader] || "").trim().toUpperCase();
    var indicator = String(row[indicatorHeader] || "").trim();
    if (!/^[A-Z]{3}$/.test(iso) || !indicator) return;
    if (!grouped[iso]) grouped[iso] = {};
    grouped[iso][indicator] = {
      value: numeric(row[yearHeader]),
      estimatesStartAfter: estimatesHeader ? numeric(row[estimatesHeader]) : null
    };
  });
  var updated = 0, historical = 0, estimated = 0, skipped = [], missing = { gdp: 0, revenue: 0, expenditure: 0 };
  var autoSaveWasEnabled = !!(manager.persistence && manager.persistence.autoSave);
  if (autoSaveWasEnabled) manager.persistence.autoSave = false;
  Object.keys(grouped).forEach(function (iso) {
    var id = "country-" + iso.toLowerCase();
    var country = manager.getCountry(id);
    if (!country) { skipped.push({ iso3: iso, reason: "country_not_registered_on_map" }); return; }
    var series = grouped[iso];
    var gdp = series[INDICATORS.gdp], revenue = series[INDICATORS.revenue], expenditure = series[INDICATORS.expenditure];
    if (!gdp || gdp.value === null) { missing.gdp += 1; skipped.push({ iso3: iso, reason: "gdp_missing" }); return; }
    if (!revenue || revenue.value === null) { missing.revenue += 1; skipped.push({ iso3: iso, reason: "government_revenue_missing" }); return; }
    if (!expenditure || expenditure.value === null) { missing.expenditure += 1; skipped.push({ iso3: iso, reason: "government_expenditure_missing" }); return; }
    if (gdp.value < 0 || revenue.value < 0 || expenditure.value < 0) {
      skipped.push({ iso3: iso, reason: "negative_or_invalid_source_value" }); return;
    }
    var annualRevenue = gdp.value * revenue.value / 100;
    var annualExpenditure = gdp.value * expenditure.value / 100;
    var startAfter = [gdp, revenue, expenditure].reduce(function (max, item) {
      return item.estimatesStartAfter === null ? max : Math.max(max, item.estimatesStartAfter);
    }, -Infinity);
    var observationType = isFinite(startAfter) && year > startAfter ? "imf_estimate_or_projection" : "historical_observation";
    if (observationType === "historical_observation") historical += 1;
    else estimated += 1;
    var fiscal = {
      gdpUsdBillions: gdp.value,
      annualRevenueUsdBillions: annualRevenue,
      annualExpenditureUsdBillions: annualExpenditure,
      annualBalanceUsdBillions: annualRevenue - annualExpenditure,
      revenuePercentOfGdp: revenue.value,
      expenditurePercentOfGdp: expenditure.value,
      balancePercentOfGdp: revenue.value - expenditure.value,
      referenceYear: year,
      observationType: observationType,
      source: "IMF World Economic Outlook",
      sourceRelease: options.sourceRelease || "October 2026 WEO",
      importedAt: Date.now(),
      units: "USD billions"
    };
    var result = manager.updateCountryDomain(id, "economy", {
      budget: 0,
      income: annualRevenue,
      expenses: annualExpenditure,
      investment: 0,
      dataStatus: "available",
      budgetModel: "annual_fiscal_flows_only",
      treasuryCashBalance: null,
      fiscal: fiscal,
      fiscalStatus: "available",
      source: "IMF World Economic Outlook",
      updatedAt: Date.now()
    }, "economy");
    if (result && result.success) updated += 1;
    else skipped.push({ iso3: iso, reason: result && result.reason || "country_update_failed" });
  });
  if (autoSaveWasEnabled) { manager.persistence.autoSave = true; manager.saveAI(); }
  return {
    success: updated > 0,
    referenceYear: year,
    updated: updated,
    historicalObservations: historical,
    estimatedOrProjected: estimated,
    skipped: skipped,
    missingSeries: missing,
    source: options.sourceRelease || "October 2026 WEO",
    note: "Annual fiscal flows were imported. Treasury cash balance was not inferred from IMF fiscal-flow data."
  };
}
ns.AIManager.prototype.importIMFFiscalData = function (raw, year, options) { return importData(this, raw, year, options); };
ns.IMFFiscalImport = {
  parseTable: parseTable,
  importData: importData,
  indicators: INDICATORS,
  definitions: {
    NGDPD: "GDP at current prices, billions of U.S. dollars",
    GGR_NGDP: "General government revenue, percent of GDP",
    GGX_NGDP: "General government total expenditure, percent of GDP"
  },
  defaultYear: DEFAULT_YEAR
};
}(typeof window !== "undefined" ? window : this));
