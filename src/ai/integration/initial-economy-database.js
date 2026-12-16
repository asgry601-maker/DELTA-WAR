(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var VERSION = "offline-initial-economy-v3";
// Natural Earth map identifiers are retained as game IDs; these aliases only bridge them to World Bank ISO/WB keys.
var DATASET_CODE_ALIASES = { SDS: "SSD", PSX: "PSE", KOS: "XKX" };
var REGIONAL = {
  Africa: { gdpPerCapita: 5200, revenue: 0.19, expense: 0.23, debt: 0.48, cash: 0.08 },
  Asia: { gdpPerCapita: 14200, revenue: 0.22, expense: 0.25, debt: 0.62, cash: 0.07 },
  Europe: { gdpPerCapita: 36500, revenue: 0.34, expense: 0.38, debt: 0.72, cash: 0.09 },
  "North America": { gdpPerCapita: 41500, revenue: 0.25, expense: 0.28, debt: 0.68, cash: 0.08 },
  "South America": { gdpPerCapita: 12500, revenue: 0.23, expense: 0.27, debt: 0.63, cash: 0.07 },
  Oceania: { gdpPerCapita: 32500, revenue: 0.28, expense: 0.31, debt: 0.42, cash: 0.09 },
  default: { gdpPerCapita: 12000, revenue: 0.23, expense: 0.27, debt: 0.60, cash: 0.07 }
};
function finite(value) { return typeof value === "number" && isFinite(value) && value >= 0; }
function profileFor(continent) { return REGIONAL[continent] || REGIONAL.default; }
function mapCountryCode(properties) {
  var keys = ["ADM0_A3", "ISO_A3", "ISO_A3_EH", "SOV_A3", "GU_A3"], value, i;
  for (i = 0; i < keys.length; i += 1) {
    value = properties[keys[i]];
    if (value === undefined || value === null) continue;
    value = String(value).trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(value)) return value;
  }
  return "";
}
function estimateCountry(feature, country, dataRecord) {
  var props = feature && feature.properties || {};
  var economy = country.economy || {};
  dataRecord = dataRecord || {};
  var pop = Number(props.POP_EST || props.POPULATION || dataRecord.population || 0);
  if (!isFinite(pop) || pop < 0) pop = 0;
  var profile = profileFor(props.CONTINENT || country.geography && country.geography.continent);
  var fiscal = economy.fiscal || {};
  var hasExistingFiscal = finite(Number(fiscal.gdpUsdBillions)) && Number(fiscal.gdpUsdBillions) > 0 &&
    finite(Number(fiscal.annualRevenueUsdBillions)) && finite(Number(fiscal.annualExpenditureUsdBillions));
  var hasDatasetGDP = finite(dataRecord.gdp) && dataRecord.gdp > 0;
  var hasDatasetRevenue = finite(dataRecord.annualRevenue);
  var hasDatasetExpenses = finite(dataRecord.annualExpenses);
  var hasDatasetFiscal = hasDatasetGDP && hasDatasetRevenue && hasDatasetExpenses;
  var hasFiscal = hasExistingFiscal || hasDatasetFiscal;
  var gdp = hasExistingFiscal ? Number(fiscal.gdpUsdBillions) : hasDatasetGDP ? Number(dataRecord.gdp) : (pop * profile.gdpPerCapita / 1000000000);
  if (!(gdp > 0)) gdp = 0.05;
  var revenue = hasExistingFiscal ? Number(fiscal.annualRevenueUsdBillions) : hasDatasetRevenue ? Number(dataRecord.annualRevenue) : gdp * profile.revenue;
  var expense = hasExistingFiscal ? Number(fiscal.annualExpenditureUsdBillions) : hasDatasetExpenses ? Number(dataRecord.annualExpenses) : gdp * profile.expense;
  var existingCash = economy.treasuryCashBalance;
  var existingDebt = economy.simulatedDebtBalance;
  var cash = existingCash !== null && existingCash !== undefined && finite(Number(existingCash)) ? Number(existingCash) : finite(dataRecord.treasuryCash) ? Number(dataRecord.treasuryCash) : expense * profile.cash;
  var debt = existingDebt !== null && existingDebt !== undefined && finite(Number(existingDebt)) ? Number(existingDebt) : finite(dataRecord.governmentDebt) ? Number(dataRecord.governmentDebt) : gdp * profile.debt;
  return {
    gdpUsdBillions: gdp,
    annualRevenueUsdBillions: revenue,
    annualExpenditureUsdBillions: expense,
    annualBalanceUsdBillions: revenue - expense,
    treasuryCashUsdBillions: cash,
    governmentDebtUsdBillions: debt,
    referenceYear: hasExistingFiscal ? (fiscal.referenceYear || 2025) : dataRecord.referenceYear || 2025,
    source: hasExistingFiscal ? (fiscal.source || "Existing fiscal dataset") : dataRecord.source || "Offline regional baseline estimate",
    basis: hasExistingFiscal ? "existing_fiscal_data_with_estimated_opening_balances" : hasDatasetFiscal ? "country_level_world_bank_indicators_with_estimated_opening_cash" : hasDatasetGDP ? "world_bank_gdp_with_missing_fiscal_fields_estimated" : "population_and_regional_fiscal_ratios",
    dataCoverage: dataRecord.coverage || (hasExistingFiscal ? "existing_fiscal_source" : "estimated"),
    observationYears: dataRecord.observationYears || null,
    datasetVersion: VERSION,
    generatedAt: dataRecord.generatedAt || "2026-12-15"
  };
}
function build(manager, features, dataset) {
  if (!manager || !manager.countries) return { success: false, reason: "manager_unavailable" };
  dataset = dataset || ns.InitialEconomyData || {};
  var datasetCountries = dataset.countries || {};
  var previousAutoSave = !!(manager.persistence && manager.persistence.autoSave);
  if (manager.persistence) manager.persistence.autoSave = false;
  var updated = 0, skipped = 0, failed = [], total = 0;
  (Array.isArray(features) ? features : []).forEach(function (feature) {
    var props = feature && feature.properties || {};
    var iso = mapCountryCode(props);
    if (!iso) return;
    var countryId = "country-" + iso.toLowerCase();
    var country = manager.getCountry(countryId);
    if (!country) { skipped += 1; return; }
    total += 1;
    var economy = country.economy || {};
    if (economy.initialEconomy && economy.initialEconomy.datasetVersion === VERSION) { skipped += 1; return; }
    if (Number(economy.economyTurnCount) > 0 || (Array.isArray(economy.transactionLedger) && economy.transactionLedger.length)) {
      skipped += 1;
      return;
    }
    var dataRecordCode = DATASET_CODE_ALIASES[iso] || iso;
    var dataRecord = datasetCountries[dataRecordCode] || {};
    if (!dataRecord.generatedAt) dataRecord.generatedAt = dataset.generatedAt || null;
    var initial = estimateCountry(feature, country, dataRecord);
    var patch = {
      initialEconomy: initial,
      fiscal: economy.fiscal || {
        gdpUsdBillions: initial.gdpUsdBillions,
        annualRevenueUsdBillions: initial.annualRevenueUsdBillions,
        annualExpenditureUsdBillions: initial.annualExpenditureUsdBillions,
        annualBalanceUsdBillions: initial.annualBalanceUsdBillions,
        revenuePercentOfGdp: initial.gdpUsdBillions ? initial.annualRevenueUsdBillions / initial.gdpUsdBillions * 100 : 0,
        expenditurePercentOfGdp: initial.gdpUsdBillions ? initial.annualExpenditureUsdBillions / initial.gdpUsdBillions * 100 : 0,
        referenceYear: initial.referenceYear,
        observationType: initial.dataCoverage === "central_government" ? "static_world_bank_observation" : "initial_estimate",
        source: initial.source,
        units: "USD billions"
      },
      income: initial.annualRevenueUsdBillions,
      expenses: initial.annualExpenditureUsdBillions,
      treasuryCashBalance: initial.treasuryCashUsdBillions,
      simulatedDebtBalance: initial.governmentDebtUsdBillions,
      dataStatus: "available",
      fiscalStatus: "available",
      budgetModel: "offline_initial_economy_database",
      source: initial.source,
      updatedAt: Date.now()
    };
    var result = manager.updateCountryDomain(countryId, "economy", patch, "economy");
    if (result && result.success) updated += 1;
    else failed.push({ countryId: countryId, reason: result && result.reason || "update_failed" });
  });
  if (manager.persistence) manager.persistence.autoSave = previousAutoSave;
  if (previousAutoSave && updated) manager.saveAI();
  return { success: failed.length === 0, version: VERSION, countriesFound: total, updated: updated, skipped: skipped, failed: failed };
}
ns.InitialEconomyDatabase = { build: build, version: VERSION };
}(typeof window !== "undefined" ? window : this));
