(function () {
"use strict";
function byId(id) { return document.getElementById(id); }
function formatBillions(value) {
  var n = Number(value);
  return isFinite(n) ? "$" + n.toFixed(3) + "B" : "—";
}
function addInfoRow(parent, label, value) {
  var row = document.createElement("div");
  row.className = "info-row gfs-info-row";
  var name = document.createElement("span");
  var val = document.createElement("strong");
  name.textContent = label;
  val.textContent = value === undefined || value === null || value === "" ? "—" : String(value);
  row.appendChild(name);
  row.appendChild(val);
  parent.appendChild(row);
}
function selectedCountry() {
  var manager = window.DeltaWarAI && window.DeltaWarAI.manager;
  var title = byId("country-name");
  if (!manager || !title) return null;
  var name = String(title.textContent || "").trim().toUpperCase();
  var ids = manager.listCountryIds();
  for (var i = 0; i < ids.length; i += 1) {
    var country = manager.getCountry(ids[i]);
    if (country && country.identity && String(country.identity.name || "").trim().toUpperCase() === name) return country;
  }
  return null;
}
function refreshCountryGfsRows() {
  var box = byId("country-tab-content");
  var activeTab = document.querySelector('[data-country-tab="1"].active');
  if (!box || !activeTab || box.querySelector(".gfs-info-row")) return;
  var country = selectedCountry();
  var gfs = country && country.economy && country.economy.gfsOpeningBalance;
  if (!gfs) return;
  var cash = gfs.cashUsdBillions;
  var debt = gfs.debtUsdBillions;
  var cashText = cash === undefined ? "Not imported / not comparable" : formatBillions(cash);
  var debtText = debt === undefined ? "Not imported / not comparable" : formatBillions(debt);
  if (cash === undefined && gfs.cashReportedValue !== undefined) cashText = gfs.cashReportedValue + " " + (gfs.units.cash || "local units");
  if (debt === undefined && gfs.debtReportedValue !== undefined) debtText = gfs.debtReportedValue + " " + (gfs.units.debt || "local units");
  addInfoRow(box, "IMF cash & deposits", cashText);
  addInfoRow(box, "IMF gross debt", debtText);
  addInfoRow(box, "GFS reference year", gfs.referenceYear);
  addInfoRow(box, "Government coverage", gfs.governmentCoverage);
  addInfoRow(box, "Opening balance status", gfs.seedStatus || "Reported; not seeded");
  if (gfs.cashStatus && gfs.cashStatus !== "comparable_usd_value") addInfoRow(box, "Cash data note", gfs.cashStatus);
  if (gfs.debtStatus && gfs.debtStatus !== "comparable_usd_value") addInfoRow(box, "Debt data note", gfs.debtStatus);
}
function readFile(input, callback) {
  var file = input && input.files && input.files[0];
  if (!file) { callback(null, ""); return; }
  var reader = new FileReader();
  reader.onload = function () { callback(null, String(reader.result || "")); };
  reader.onerror = function () { callback(new Error("Could not read " + file.name)); };
  reader.readAsText(file);
}
function installPanel() {
  var card = byId("module-card");
  var target = card && card.querySelector(".module-import");
  if (!target || byId("imf-gfs-panel")) return;
  var panel = document.createElement("section");
  panel.id = "imf-gfs-panel";
  panel.className = "gfs-import-panel";
  panel.innerHTML =
    '<h3>IMF Government Finance Statistics</h3>' +
    '<p>Import the annual GFS Balance Sheet and Statement of Sources and Uses of Cash exports. The balance sheet provides reported cash/deposits and gross debt where available.</p>' +
    '<label for="imf-gfs-year">GFS reference year</label>' +
    '<input id="imf-gfs-year" type="number" min="1980" max="2035" value="2025">' +
    '<label for="imf-gfs-balance-file">GFS Balance Sheet file (CSV / TSV)</label>' +
    '<input id="imf-gfs-balance-file" type="file" accept=".csv,.txt,.tsv">' +
    '<label for="imf-gfs-cash-file">Sources and Uses of Cash file (CSV / TSV, optional)</label>' +
    '<input id="imf-gfs-cash-file" type="file" accept=".csv,.txt,.tsv">' +
    '<button type="button" id="imf-gfs-import-button">Import GFS opening balances</button>' +
    '<p id="imf-gfs-import-status">Only same-year General Government values in USD, or % GDP with matching WEO GDP, can initialize the simulation. Local-currency and coverage-mismatched values remain reported-only.</p>' +
    '<p class="gfs-source-links">Official datasets: <a href="https://data.imf.org/en/Datasets/GFS_BS" target="_blank" rel="noopener noreferrer">GFS Balance Sheet</a> · <a href="https://data.imf.org/en/Datasets/QGFS" target="_blank" rel="noopener noreferrer">QGFS</a></p>';
  target.appendChild(panel);
  byId("imf-gfs-import-button").addEventListener("click", function () {
    var status = byId("imf-gfs-import-status");
    var balanceInput = byId("imf-gfs-balance-file");
    var cashInput = byId("imf-gfs-cash-file");
    var year = Number(byId("imf-gfs-year").value) || 2025;
    if (!balanceInput.files.length && !cashInput.files.length) {
      status.textContent = "Select at least one IMF GFS file first.";
      return;
    }
    status.textContent = "Reading IMF files…";
    readFile(balanceInput, function (balanceError, balanceText) {
      if (balanceError) { status.textContent = balanceError.message; return; }
      readFile(cashInput, function (cashError, cashText) {
        if (cashError) { status.textContent = cashError.message; return; }
        var manager = window.DeltaWarAI && window.DeltaWarAI.manager;
        if (!manager || typeof manager.importIMFGFSData !== "function") {
          status.textContent = "The GFS importer is not available. Reload the game and try again.";
          return;
        }
        var result = manager.importIMFGFSData(balanceText, cashText, year);
        if (!result.success) {
          status.textContent = "Import failed: " + (result.reason || "No matching records") + ". Check that the selected files contain annual country-level GFS data.";
          return;
        }
        status.textContent = "Imported " + result.updated + " countries · Cash seeded: " + result.seededCashCountries +
          " · Gross debt seeded: " + result.seededDebtCountries + " · Reported only: " + result.reportedOnlyCountries +
          " · Skipped: " + result.skipped.length + " · Rejected rows: " + result.rejectedRows + ".";
        refreshCountryGfsRows();
        var toast = byId("toast");
        if (toast) { toast.textContent = "IMF GFS data imported"; toast.classList.add("visible"); }
      });
    });
  });
}
function start() {
  var card = byId("module-card");
  var tabBox = byId("country-tab-content");
  if (card && typeof MutationObserver !== "undefined") {
    new MutationObserver(function () { installPanel(); }).observe(card, { childList: true, subtree: true });
  }
  if (tabBox && typeof MutationObserver !== "undefined") {
    new MutationObserver(function () { refreshCountryGfsRows(); }).observe(tabBox, { childList: true });
  }
  document.addEventListener("click", function (event) {
    var target = event.target;
    while (target && target !== document && !(target.matches && target.matches('[data-section="Economy"]'))) target = target.parentNode;
    if (target && target !== document) window.setTimeout(installPanel, 0);
  });
  installPanel();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
}());
