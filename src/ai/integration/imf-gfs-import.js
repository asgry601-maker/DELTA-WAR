(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var DEFAULT_YEAR = 2025;
function splitLine(line, delimiter) {
  var out = [], value = "", quoted = false, i, ch;
  for (i = 0; i < line.length; i += 1) {
    ch = line.charAt(i);
    if (ch === '"') {
      if (quoted && line.charAt(i + 1) === '"') { value += '"'; i += 1; }
      else quoted = !quoted;
    } else if (ch === delimiter && !quoted) { out.push(value); value = ""; }
    else value += ch;
  }
  out.push(value);
  return out;
}
function parseTable(raw) {
  var source = String(raw || "").replace(/^\uFEFF/, "");
  var first = source.split(/\r?\n/, 1)[0] || "";
  var delimiter = first.split("\t").length > first.split(",").length ? "\t" : ",";
  var lines = source.split(/\r?\n/);
  var headers = splitLine(lines.shift() || "", delimiter).map(function (v) { return v.trim().replace(/^"|"$/g, ""); });
  var rows = [];
  lines.forEach(function (line) {
    if (!line.trim()) return;
    var values = splitLine(line, delimiter), row = {};
    headers.forEach(function (header, i) { row[header] = (values[i] === undefined ? "" : values[i]).trim().replace(/^"|"$/g, ""); });
    rows.push(row);
  });
  return { headers: headers, rows: rows };
}
function norm(value) { return String(value || "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").replace(/\s+/g, " ").trim(); }
function findHeader(headers, names) {
  var normalized = headers.map(function (h) { return norm(h).replace(/[^a-z0-9]/g, ""); });
  for (var i = 0; i < names.length; i += 1) {
    var target = norm(names[i]).replace(/[^a-z0-9]/g, "");
    var index = normalized.indexOf(target);
    if (index !== -1) return headers[index];
  }
  return null;
}
function number(value) {
  if (value === undefined || value === null || String(value).trim() === "" || /^(n\/a|na|--|\.\.)$/i.test(String(value).trim())) return null;
  var result = Number(String(value).replace(/,/g, ""));
  return isFinite(result) ? result : null;
}
function classify(label) {
  var s = norm(label);
  if ((s.indexOf("cash and deposits") !== -1 || s.indexOf("currency and deposits") !== -1 || s.indexOf("cash equivalents") !== -1) && s.indexOf("change in") === -1) return "cash";
  if ((s.indexOf("gross debt") !== -1 || s.indexOf("debt gross") !== -1) && s.indexOf("net debt") === -1) return "debt";
  if (s.indexOf("total sources of cash") !== -1 || s.indexOf("total cash receipts") !== -1 || s.indexOf("cash inflows") !== -1) return "cashReceipts";
  if (s.indexOf("total uses of cash") !== -1 || s.indexOf("total cash payments") !== -1 || s.indexOf("cash outflows") !== -1) return "cashPayments";
  return null;
}
function coverageName(value) {
  var s = norm(value);
  if (!s) return "unspecified";
  if (s.indexOf("general government") !== -1 || s === "gg" || s.indexOf("s13") !== -1) return "general_government";
  if (s.indexOf("budgetary central") !== -1 || s === "bcg") return "budgetary_central_government";
  if (s.indexOf("central government") !== -1 || s === "cg") return "central_government";
  return s.replace(/\s+/g, "_");
}
function unitInfo(row, unitHeader, multiplierHeader) {
  var unit = norm(unitHeader ? row[unitHeader] : "");
  var multiplier = multiplierHeader ? number(row[multiplierHeader]) : null;
  var factor = multiplier === null ? 1 : Math.pow(10, multiplier);
  if (unit.indexOf("percent") !== -1 || unit.indexOf("% of gdp") !== -1 || unit === "pc gdp" || unit === "pc of gdp") return { kind: "percent_gdp", factor: 1, label: "percent_of_gdp" };
  if (unit.indexOf("usd") !== -1 || unit.indexOf("us dollar") !== -1) {
    if (unit.indexOf("billion") !== -1) factor = 1e9;
    else if (unit.indexOf("million") !== -1) factor = 1e6;
    else if (unit.indexOf("thousand") !== -1) factor = 1e3;
    return { kind: "usd", factor: factor, label: unit || "USD" };
  }
  if (unit.indexOf("domestic currency") !== -1 || unit === "xdc" || unit.indexOf("national currency") !== -1) return { kind: "local_currency", factor: factor, label: unit || "domestic_currency" };
  return { kind: "unknown", factor: factor, label: unit || "unspecified" };
}
function parseRows(raw, year) {
  if (!raw) return { records: {}, rows: 0, rejected: 0, reason: "file_not_provided" };
  var table = parseTable(raw), h = table.headers;
  var isoH = findHeader(h, ["ISO3", "ISO_A3", "ISO", "REF_AREA", "COUNTRY_CODE", "COUNTRY"]);
  var indicatorH = findHeader(h, ["INDICATOR", "INDICATOR_NAME", "MEASURE", "SUBJECT", "SERIES_NAME", "GFS_ITEM", "ITEM", "SERIES"]);
  var yearH = findHeader(h, ["TIME_PERIOD", "YEAR", "REFERENCE_YEAR", "PERIOD", "TIME"]);
  var valueH = findHeader(h, ["OBS_VALUE", "OBSERVATION_VALUE", "VALUE", "DATA_VALUE"]);
  var unitH = findHeader(h, ["UNIT_MEASURE", "UNIT", "UNIT_NAME", "UNITS"]);
  var multiplierH = findHeader(h, ["UNIT_MULT", "UNIT_MULTIPLIER", "MULTIPLIER"]);
  var coverageH = findHeader(h, ["GOVERNMENT_LEVEL", "GOVERNMENT", "SUBSECTOR", "SECTOR", "REF_SECTOR", "GOV_COVERAGE"]);
  var frequencyH = findHeader(h, ["FREQ", "FREQUENCY"]);
  var wideYearH = findHeader(h, [String(year)]);
  var records = {}, rejected = 0, accepted = 0;
  if (!isoH || !indicatorH || (!yearH && !wideYearH) || (!valueH && !wideYearH)) {
    return { records: records, rows: 0, rejected: table.rows.length, reason: "unrecognized_imf_gfs_csv",
      required: ["ISO3/REF_AREA", "INDICATOR/MEASURE", "TIME_PERIOD/YEAR", "OBS_VALUE/VALUE", "UNIT_MEASURE"] };
  }
  table.rows.forEach(function (row) {
    var iso = String(row[isoH] || "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(iso)) { rejected += 1; return; }
    var kind = classify(row[indicatorH]);
    if (!kind) return;
    var period = String(yearH ? row[yearH] : row[wideYearH] || "").trim();
    if (period !== String(year)) return;
    if (frequencyH && String(row[frequencyH] || "").trim() && !/^(A|ANNUAL|YEAR)$/i.test(String(row[frequencyH]).trim())) return;
    var value = number(valueH ? row[valueH] : row[wideYearH]);
    if (value === null || value < 0) { rejected += 1; return; }
    var coverage = coverageName(coverageH ? row[coverageH] : "");
    var unit = unitInfo(row, unitH, multiplierH);
    var key = iso + "|" + coverage;
    if (!records[key]) records[key] = { iso3: iso, year: year, coverage: coverage, values: {}, units: {}, labels: {}, duplicates: {} };
    var rec = records[key];
    if (rec.values[kind] !== undefined) { rec.duplicates[kind] = true; return; }
    rec.values[kind] = value;
    rec.units[kind] = unit;
    rec.labels[kind] = String(row[indicatorH] || "");
    accepted += 1;
  });
  return { records: records, rows: accepted, rejected: rejected, reason: null };
}
function toUsdBillions(value, unit, fiscal) {
  if (!unit || unit.kind === "unknown") return { value: null, reason: "unit_unknown" };
  if (unit.kind === "usd") return { value: value * unit.factor / 1e9, reason: null };
  if (unit.kind === "percent_gdp") {
    if (!fiscal || Number(fiscal.referenceYear) <= 0 || !isFinite(Number(fiscal.gdpUsdBillions))) return { value: null, reason: "matching_year_gdp_required" };
    return { value: Number(fiscal.gdpUsdBillions) * value / 100, reason: null };
  }
  return { value: null, reason: "local_currency_not_converted" };
}
function importData(manager, balanceSheetRaw, cashFlowRaw, year, options) {
  options = options || {};
  year = Number(year) || DEFAULT_YEAR;
  if (!manager || typeof manager.getCountry !== "function") return { success: false, reason: "invalid_manager" };
  var bs = parseRows(balanceSheetRaw, year);
  var cf = parseRows(cashFlowRaw, year);
  if (bs.reason && cf.reason) return { success: false, reason: bs.reason + ";" + cf.reason, required: bs.required || cf.required };
  var combined = {};
  [bs, cf].forEach(function (parsed) {
    Object.keys(parsed.records).forEach(function (key) {
      if (!combined[key]) combined[key] = { iso3: parsed.records[key].iso3, year: year, coverage: parsed.records[key].coverage, values: {}, units: {}, labels: {}, duplicates: {} };
      var target = combined[key], source = parsed.records[key];
      Object.keys(source.values).forEach(function (kind) {
        if (target.values[kind] !== undefined) target.duplicates[kind] = true;
        else { target.values[kind] = source.values[kind]; target.units[kind] = source.units[kind]; target.labels[kind] = source.labels[kind]; }
      });
      Object.keys(source.duplicates).forEach(function (kind) { target.duplicates[kind] = true; });
    });
  });
  var updated = 0, seededCash = 0, seededDebt = 0, reportedOnly = 0, skipped = [];
  var autosave = !!(manager.persistence && manager.persistence.autoSave);
  if (autosave) manager.persistence.autoSave = false;
  try {
    Object.keys(combined).forEach(function (key) {
      var rec = combined[key], id = "country-" + rec.iso3.toLowerCase(), country = manager.getCountry(id);
      if (!country) { skipped.push({ iso3: rec.iso3, reason: "country_not_registered" }); return; }
      var economy = country.economy || {}, fiscal = economy.fiscal || {};
      var patch = {
        gfsOpeningBalance: {
          source: "IMF Government Finance Statistics",
          dataset: "GFS Balance Sheet / Statement of Sources and Uses of Cash",
          referenceYear: year,
          governmentCoverage: rec.coverage,
          units: {},
          labels: {},
          importedAt: Date.now()
        }
      };
      var sameYearAndCoverage = rec.coverage === "general_government" && Number(fiscal.referenceYear) === year;
      var gameAlreadyStarted = Number(economy.economyTurnCount) > 0 ||
        (Array.isArray(economy.economyTransactions) && economy.economyTransactions.length > 0);
      var canSeed = sameYearAndCoverage && !gameAlreadyStarted;
      var hasAny = false, cashWasSeeded = false, debtWasSeeded = false;
      ["cash", "debt", "cashReceipts", "cashPayments"].forEach(function (kind) {
        if (rec.values[kind] === undefined) return;
        hasAny = true;
        if (rec.duplicates[kind]) { patch.gfsOpeningBalance[kind + "Status"] = "ambiguous_duplicate_rows"; return; }
        var converted = toUsdBillions(rec.values[kind], rec.units[kind], fiscal);
        patch.gfsOpeningBalance.units[kind] = rec.units[kind].label;
        patch.gfsOpeningBalance.labels[kind] = rec.labels[kind];
        if (converted.value === null) {
          patch.gfsOpeningBalance[kind + "ReportedValue"] = rec.values[kind] * (rec.units[kind] ? rec.units[kind].factor : 1);
          patch.gfsOpeningBalance[kind + "Status"] = converted.reason;
          return;
        }
        patch.gfsOpeningBalance[kind + "UsdBillions"] = Math.round(converted.value * 1e6) / 1e6;
        patch.gfsOpeningBalance[kind + "Status"] = canSeed ? "comparable_usd_value" : (gameAlreadyStarted ? "game_already_started" : "reported_not_seeded");
        if (canSeed && kind === "cash") {
          patch.treasuryCashBalance = patch.gfsOpeningBalance.cashUsdBillions;
          patch.budget = patch.treasuryCashBalance;
          patch.treasuryBaseline = "imf_gfs_reported_cash_and_deposits";
          cashWasSeeded = true;
        }
        if (canSeed && kind === "debt") {
          patch.reportedGrossDebtUsdBillions = patch.gfsOpeningBalance.debtUsdBillions;
          patch.simulatedDebtBalance = patch.gfsOpeningBalance.debtUsdBillions;
          patch.debtBaseline = "imf_gfs_reported_gross_debt";
          debtWasSeeded = true;
        }
      });
      if (!hasAny) return;
      if (cashWasSeeded || debtWasSeeded) patch.gfsOpeningBalance.seedStatus = "comparable_year_and_general_government";
      else if (gameAlreadyStarted) patch.gfsOpeningBalance.seedStatus = "game_already_started";
      else patch.gfsOpeningBalance.seedStatus = "reported_only_not_comparable_or_convertible";
      var result = manager.updateCountryDomain(id, "economy", patch, "economy");
      if (result && result.success) {
        updated += 1;
        if (cashWasSeeded) seededCash += 1;
        if (debtWasSeeded) seededDebt += 1;
        if (!cashWasSeeded && !debtWasSeeded) reportedOnly += 1;
      } else skipped.push({ iso3: rec.iso3, reason: result && result.reason || "country_update_failed" });
    });
  } finally {
    if (autosave) { manager.persistence.autoSave = true; manager.saveAI(); }
  }
  return {
    success: updated > 0,
    referenceYear: year,
    updated: updated,
    seededCashCountries: seededCash,
    seededDebtCountries: seededDebt,
    reportedOnlyCountries: reportedOnly,
    balanceSheetRows: bs.rows,
    cashFlowRows: cf.rows,
    rejectedRows: bs.rejected + cf.rejected,
    skipped: skipped,
    source: "IMF Government Finance Statistics",
    note: "Balances seed the simulation only before the first turn, when denominated in USD (or % GDP with same-year WEO GDP) and reported for general government in the same year as WEO fiscal flows. Local-currency values and coverage mismatches remain reported-only."
  };
}
ns.AIManager.prototype.importIMFGFSData = function (balanceSheetRaw, cashFlowRaw, year, options) {
  return importData(this, balanceSheetRaw, cashFlowRaw, year, options);
};
ns.IMFGFSImport = { parseTable: parseTable, parseRows: parseRows, classify: classify, importData: importData, defaultYear: DEFAULT_YEAR };
}(typeof window !== "undefined" ? window : this));
