# Initial country leaders snapshot

- Snapshot date: 2026-12-15
- Storage: local JavaScript data; no live API is called during gameplay.
- Source: [World Leaders Current](https://github.com/open-data-archive/world-leaders-current), which publishes a daily snapshot for 30 tracked entries across ASEAN and G20. Two entries are supranational organizations, so this game file currently contains 28 sovereign-country records.
- Source data file: [all-leaders.json](https://raw.githubusercontent.com/open-data-archive/world-leaders-current/main/data/current/all-leaders.json)

## Display rule

The country information panel displays the head of government when the source provides one; otherwise it falls back to the head of state. The original full name remains in the local data. Long names are shortened only for display.

Countries not covered by the source are shown as "Not listed in offline snapshot" rather than receiving an invented or stale name. This is a coverage limitation to expand in a later data pass.

The source is community-maintained and compiled from Wikidata/Wikipedia; leadership changes should be checked against authoritative national sources before future snapshot updates.
