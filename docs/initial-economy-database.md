# Offline Initial Economy Database

## Purpose
Build each registered map country's starting economic profile once, without a live IMF or World Bank connection during gameplay. The generated profile is saved with the normal game state and is not refreshed on later turns.

## Inputs
- Population and continent from the map's Natural Earth feature properties.
- Existing country fiscal observations already present in the save, if any (for example, data previously imported from IMF WEO).

## Fallback model
When a country has no usable fiscal observation, the builder estimates nominal GDP from population and a broad continent-level GDP-per-capita baseline. It then derives annual government revenue and expenditure from broad regional ratios, opening cash from a share of annual expenditure, and gross government debt from a share of GDP.

These fallback values are scenario estimates, not researched country-specific treasury statements. The current implementation is a first-pass playable baseline; it does not yet contain a verified, country-by-country historical treasury dataset. The game UI does not display the internal estimation metadata.

## Stored fields
Each country receives economy.initialEconomy with GDP, annual revenue, annual expenditure, annual balance, opening treasury cash, opening government debt, reference year, internal source/basis metadata, and dataset version.

The builder also initializes the existing simulation fields (income, expenses, treasuryCashBalance, and simulatedDebtBalance) so the five-hour economy simulation can use the starting values.

## Safety and idempotency
- Existing imported fiscal data is retained and takes priority over regional estimates.
- Countries with an economy turn or transaction history are not reseeded.
- A country already built with the current dataset version is not rebuilt.
- Autosave is paused during the batch and saved once after successful updates.
- No API requests are made by this module.

## Validation performed
Syntax checks passed for the new builder and the updated main script. A synthetic manager test verified: fallback seeding, use of existing fiscal data, protection of a started country, repeat-run idempotency, and one batch save. No real IMF export or full browser/game runtime test has been performed.
