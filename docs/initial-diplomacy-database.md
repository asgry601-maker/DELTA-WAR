# Initial diplomacy baseline

## Snapshot
- Scenario baseline date: 2026-12-13
- Dataset version: initial-diplomacy-2026-12-13-v1
- Runtime behavior: local static data only; no diplomacy API or live negotiation service is used.

## What is seeded
- Verified memberships and statuses for NATO, the EU, ASEAN, BRICS, the SCO, the GCC, and the CSTO.
- BRICS partner-country status is stored separately from full membership. Saudi Arabia is marked as disputed because official sources describe its status differently.
- Armenia is stored as a CSTO member with participation suspended, rather than silently treating it as an active participant.
- EU country-based restrictive-measures regimes are recorded as targeted/regime-specific measures, not blanket embargoes.
- A small set of sourced active interstate-conflict records is seeded separately from organizational membership.

## Important modeling rules
- Shared membership in an organization does not automatically create a bilateral treaty or a high friendship score.
- BRICS and ASEAN membership are not treated as collective-defence commitments.
- SCO membership is not treated as a NATO-style mutual-defence guarantee.
- NATO and CSTO are marked as collective-defence frameworks. The EU is recorded as a political/economic union with a mutual-assistance clause, not as NATO.
- Missing bilateral data is left unscored rather than filled with invented relations.
- The current baseline is not yet a complete country-pair matrix. Direct bilateral friendships, trade agreements, diplomatic disputes, and additional conflict/peace statuses will be expanded in later data passes.

## Sources
- NATO members: https://www.nato.int/en/about-us/organization/nato-member-countries
- EU member states: https://eur-lex.europa.eu/EN/legal-content/glossary/member-states.html
- ASEAN member states: https://asean.org/member-states
- BRICS membership and partners (India, 2026): https://www.pib.gov.in/PressReleasePage.aspx?PRID=2308611&lang=1&reg=3
- BRICS Saudi status nuance (Bank of Russia): https://www.cbr.ru/eng/about_br/ip/momo/brics
- SCO membership and partner statuses: https://eng.sectsco.org/20260306/2185609.html
- GCC member states: https://www.gcc-sg.org/en/AboutUs/MemberStates/Pages/default.aspx
- CSTO membership: https://en.odkb-csto.org/news/news_odkb/k-godovshchine-podpisaniya-ustava-odkb/
- CSTO statement on Armenia's suspended participation: https://en.odkb-csto.org/news/news_odkb/generalnyy-sekretar-odkb-dal-intervyu-tass/
- EU sanctions regimes: https://www.consilium.europa.eu/topics/sanctions/
- Russia–Ukraine conflict snapshot: https://understandingwar.org/research/russia-ukraine/russian-offensive-campaign-assessment-december-11-2026/
- Iran conflict background: https://www.everycrsreport.com/reports/R48887.html
