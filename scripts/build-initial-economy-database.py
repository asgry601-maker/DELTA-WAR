#!/usr/bin/env python3
# Static data preparation pipeline; never imported by the game runtime.
"""Build a static, offline country finance dataset from public World Bank indicators.

Run only during development/data preparation. The game itself reads the generated
JSON/JS files and makes no requests to external data providers.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

BASE = "https://api.worldbank.org/v2/country/all/indicator/{code}"
INDICATORS = {
    "gdp": "NY.GDP.MKTP.CD",
    "revenue_pct_gdp": "GC.REV.XGRT.GD.ZS",
    "expense_pct_gdp": "GC.XPN.TOTL.GD.ZS",
    "debt_pct_gdp": "GC.DOD.TOTL.GD.ZS",
    "population": "SP.POP.TOTL",
}
START_YEAR = 2018
END_YEAR = datetime.now(timezone.utc).year - 1
COUNTRY_REGIONS = {}
REGIONAL_CASH_RATIO = {
    "AFE": 0.072, "AFW": 0.068, "EAS": 0.080, "ECS": 0.090, "LCN": 0.075,
    "MEA": 0.070, "NAC": 0.085, "SAS": 0.070, "SSF": 0.075,
    "default": 0.075,
}

def fetch_country_regions():
    params = urllib.parse.urlencode({"format": "json", "per_page": "400"})
    url = "https://api.worldbank.org/v2/country?" + params
    request = urllib.request.Request(url, headers={"User-Agent": "DELTA-WAR-offline-dataset-builder/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
        raise RuntimeError("Unexpected World Bank country metadata response")
    for item in payload[1]:
        iso3 = item.get("id") or item.get("iso3Code") or item.get("iso3code")
        region = (item.get("region") or {}).get("id")
        if iso3 and len(iso3) == 3 and region and region != "NA":
            COUNTRY_REGIONS[iso3.upper()] = region

def fetch_indicator(code):
    params = urllib.parse.urlencode({
        "date": str(START_YEAR) + ":" + str(END_YEAR),
        "format": "json",
        "per_page": "20000",
    })
    url = BASE.format(code=code) + "?" + params
    request = urllib.request.Request(url, headers={"User-Agent": "DELTA-WAR-offline-dataset-builder/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
        raise RuntimeError("Unexpected World Bank response for " + code)
    records = {}
    for item in payload[1]:
        country = item.get("country") or {}
        iso3 = item.get("countryiso3code") or item.get("countryiso3Code")
        year = item.get("date")
        value = item.get("value")
        if not iso3 or not year or value is None:
            continue
        try:
            number = float(value)
            year_num = int(year)
        except (TypeError, ValueError):
            continue
        if iso3.isalpha() and len(iso3) == 3 and iso3.upper() in COUNTRY_REGIONS and START_YEAR <= year_num <= END_YEAR:
            iso3 = iso3.upper()
            records.setdefault(iso3, {})[year_num] = number
    return records

def latest_at_or_before(series, year):
    candidates = [(y, v) for y, v in series.items() if y <= year]
    return max(candidates, key=lambda pair: pair[0]) if candidates else (None, None)

def main():
    print("Downloading country metadata", flush=True)
    fetch_country_regions()
    print("World Bank country metadata records:", len(COUNTRY_REGIONS), flush=True)
    all_data = {}
    for name, code in INDICATORS.items():
        print("Downloading", name, code, flush=True)
        all_data[name] = fetch_indicator(code)
        time.sleep(0.25)

    countries = {}
    all_iso = set()
    for series in all_data.values():
        all_iso.update(series.keys())

    for iso3 in sorted(all_iso):
        rev = all_data["revenue_pct_gdp"].get(iso3, {})
        exp = all_data["expense_pct_gdp"].get(iso3, {})
        common_years = sorted(set(rev.keys()).intersection(exp.keys()), reverse=True)
        fiscal_year = common_years[0] if common_years else None
        gdp_series = all_data["gdp"].get(iso3, {})
        pop_series = all_data["population"].get(iso3, {})
        debt_series = all_data["debt_pct_gdp"].get(iso3, {})

        gdp_year, gdp_value = latest_at_or_before(gdp_series, fiscal_year if fiscal_year else END_YEAR)
        pop_year, population = latest_at_or_before(pop_series, END_YEAR)
        debt_year, debt_pct = latest_at_or_before(debt_series, fiscal_year if fiscal_year else END_YEAR)
        debt_gdp_year, debt_gdp_value = latest_at_or_before(gdp_series, debt_year if debt_year else END_YEAR)
        revenue_pct = rev.get(fiscal_year) if fiscal_year is not None else None
        expense_pct = exp.get(fiscal_year) if fiscal_year is not None else None

        record = {
            "iso3": iso3,
            "source": "World Bank World Development Indicators",
            "sourceUrl": "https://data.worldbank.org/indicator/",
            "coverage": "central_government",
            "worldBankRegion": COUNTRY_REGIONS.get(iso3),
            "referenceYear": fiscal_year or gdp_year or END_YEAR,
            "gdp": None,
            "annualRevenue": None,
            "annualExpenses": None,
            "governmentDebt": None,
            "treasuryCash": None,
            "population": population,
            "observationYears": {
                "gdp": gdp_year,
                "revenue": fiscal_year,
                "expenses": fiscal_year,
                "debt": debt_year,
                "debtGdp": debt_gdp_year,
                "population": pop_year
            },
            "indicators": {
                "gdp": INDICATORS["gdp"],
                "revenuePercentOfGdp": INDICATORS["revenue_pct_gdp"],
                "expensePercentOfGdp": INDICATORS["expense_pct_gdp"],
                "debtPercentOfGdp": INDICATORS["debt_pct_gdp"]
            }
        }
        if gdp_value is not None and gdp_value > 0:
            record["gdp"] = gdp_value / 1_000_000_000
        if record["gdp"] is not None and revenue_pct is not None and revenue_pct >= 0:
            record["annualRevenue"] = record["gdp"] * revenue_pct / 100
        if record["gdp"] is not None and expense_pct is not None and expense_pct >= 0:
            record["annualExpenses"] = record["gdp"] * expense_pct / 100
        if debt_gdp_value is not None and debt_gdp_value > 0 and debt_pct is not None and debt_pct >= 0:
            record["governmentDebt"] = (debt_gdp_value / 1_000_000_000) * debt_pct / 100
            record["debtPercentOfGdp"] = debt_pct
        if revenue_pct is not None:
            record["revenuePercentOfGdp"] = revenue_pct
        if expense_pct is not None:
            record["expensePercentOfGdp"] = expense_pct
        if record["annualExpenses"] is not None:
            # World Bank WDI does not provide a harmonized government cash-on-hand
            # stock for all countries. Keep this explicit fallback separate.
            region = COUNTRY_REGIONS.get(iso3)
            cash_ratio = REGIONAL_CASH_RATIO.get(region, REGIONAL_CASH_RATIO["default"])
            record["treasuryCash"] = record["annualExpenses"] * cash_ratio
            record["treasuryCashBasis"] = "estimated_share_of_annual_expenses_by_world_bank_region"
        countries[iso3] = record

    output = {
        "schemaVersion": 1,
        "datasetVersion": "wb-wdi-offline-" + str(END_YEAR),
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "referenceWindow": str(START_YEAR) + "-" + str(END_YEAR),
        "sources": [
            {"name": "World Bank World Development Indicators", "url": "https://data.worldbank.org/indicator/", "license": "World Bank Open Data terms; indicator-level terms apply"},
            {"name": "World Bank Indicators API", "url": "https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api"}
        ],
        "methodology": "Country-level GDP and fiscal ratios use the latest common year for central-government revenue and expense where available. GDP and debt use the latest observation at or before that fiscal year. Treasury cash is estimated separately because the selected WDI indicators do not provide a harmonized cash balance for all countries.",
        "countries": countries
    }
    os.makedirs("data", exist_ok=True)
    with open("data/initial-economy-database.json", "w", encoding="utf-8") as file:
        json.dump(output, file, ensure_ascii=False, separators=(",", ":"))
    with open("src/ai/integration/initial-economy-data.js", "w", encoding="utf-8") as file:
        file.write("(function(root){root.DeltaWarAI=root.DeltaWarAI||{};root.DeltaWarAI.InitialEconomyData=")
        json.dump(output, file, ensure_ascii=False, separators=(",", ":"))
        file.write(";}(typeof window!=\"undefined\"?window:this));\n")
    print("Wrote", len(countries), "country/area records", flush=True)

if __name__ == "__main__":
    main()
