# Offline Initial Economy Database

## Purpose
The game reads a committed, static dataset. No IMF or World Bank API request is made by the game during startup or gameplay. External data retrieval happens only in the repository's data-preparation workflow.

## Dataset currently bundled
- 217 World Bank country/area records were generated for the 2018–2025 observation window.
- GDP (current US dollars): 212 records.
- Central-government revenue and expense: 141 records each, using the latest common year available for both series.
- Central-government gross debt: 62 records. Debt is converted to USD using GDP from the debt observation's own year, not a mismatched newer GDP year.
- Opening treasury cash is not harmonized and publicly reported for all countries. Where annual expense exists, it is estimated separately using a broad World Bank regional ratio; otherwise the game applies its regional fallback estimate.

## Official source indicators
- GDP: NY.GDP.MKTP.CD
- Central-government revenue (% GDP): GC.REV.XGRT.GD.ZS
- Central-government expense (% GDP): GC.XPN.TOTL.GD.ZS
- Central-government debt (% GDP): GC.DOD.TOTL.GD.ZS
- Population: SP.POP.TOTL

The World Bank Indicators API is used only by the development workflow to create the static files. The game loads `src/ai/integration/initial-economy-data.js`; the companion JSON is kept for audit and review.

## Missing observations
When a country lacks an indicator, the initializer uses any other available official fields independently and estimates only missing fields from regional baselines and map population. Existing IMF fiscal data in a save takes priority. Treasury cash and government debt remain separate balances.

## Stored fields
Each country receives `economy.initialEconomy` with GDP, annual revenue, annual expenditure, annual balance, opening treasury cash, government debt, reference year, source/basis metadata, observation-year metadata, and dataset version. The current game UI shows the financial values without displaying the internal estimation labels.

## Safety and idempotency
- Existing imported fiscal observations take priority over World Bank fallback values.
- Countries with an economy turn or transaction history are not reseeded.
- A country already built with the current initializer version is not rebuilt.
- Autosave is paused during the batch and saved once after successful updates.
- The game makes no API requests to IMF or World Bank.

## Validation
- Data-preparation workflow completed successfully and generated 217 country/area records.
- Coverage counts and representative country records were inspected.
- Debt conversion was checked to use GDP from the same observation year as the debt ratio.
- Syntax checks passed for the generated static-data script, initializer, and updated main script.
- Synthetic initializer tests verified use of country-level data, missing-field fallback, protection of countries with turns, repeat-run idempotency, and a single batch save.
- No real browser/game runtime test has been performed; local user testing is still required.


## Map-code to World Bank-code bridge — 16 December 2026
The map registry keeps Natural Earth `ADM0_A3` identifiers as stable in-game country IDs. Those identifiers are not always the same as the ISO/World Bank country keys used by the offline economic dataset. The initializer therefore translates only the dataset lookup key while preserving the existing in-game ID:

| In-game map ID | Economic dataset key | Note |
| --- | --- | --- |
| `SDS` | `SSD` | South Sudan; the current World Bank record contains population but no GDP or fiscal observations, so those values still use the regional fallback. |
| `PSX` | `PSE` | Palestine; the dataset supplies GDP, while missing fiscal fields remain estimated. |
| `KOS` | `XKX` | Kosovo; the dataset supplies GDP, while missing fiscal fields remain estimated. |

This bridge does not rename country IDs, leader keys, diplomacy references, or saved-game records. It is used only when looking up the matching World Bank row. The initializer remains idempotent: an existing save already initialized with the current version is not silently reseeded. New campaigns use the corrected lookup; existing campaign values are preserved.

A static synthetic initializer check confirmed all three map IDs resolve to their intended dataset rows, with Palestine and Kosovo using their available World Bank GDP values and South Sudan retaining its population-only fallback. This is not a browser or in-game runtime test.


## Alternate Natural Earth ISO fields
The map, map-country synchronizer, and economy initializer now use the same validated code priority: `ADM0_A3`, `ISO_A3`, `ISO_A3_EH`, `SOV_A3`, then `GU_A3`. Invalid placeholders such as `-99` are ignored rather than treated as a final code. This matters when a map provider supplies an alternate ISO code in `ISO_A3_EH` (for example, France or Norway) while its primary ISO field is `-99`. The change preserves a valid `ADM0_A3` internal ID when one exists and only falls back when earlier fields are unusable.
