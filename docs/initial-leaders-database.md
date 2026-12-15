# Initial country leaders snapshot

- Snapshot date: 20 October 2026 (latest UN Protocol public list used for this data pass).
- Runtime behavior: static offline data; no live API is called during gameplay.
- Current coverage in this pass: 61 sovereign countries across several regions. The map contains additional countries that are not yet included; those show an explicit "Not listed in offline snapshot" state rather than a guessed name.
- Primary source: [United Nations Protocol and Liaison Services — Public List of Heads of State, Heads of Government and Ministers for Foreign Affairs (20 October 2026)](https://www.un.org/dgacm/sites/www.un.org.dgacm/files/Documents_Protocol/hspmfmlist.pdf).
- Earlier cross-check for the ASEAN/G20 subset: [World Leaders Current](https://github.com/open-data-archive/world-leaders-current).

## Display rule

The country information panel shows the **Head of State** as the country's leader. When a different person heads the government, the panel also shows **Head of Government** separately. This avoids confusing presidents or monarchs with prime ministers, premiers and chancellors.

The full name is retained in the data. Long names are shortened only in the compact interface. If the source does not provide a verified officeholder, the panel does not invent one.

## Membership disclosure

International organization member lists use native expandable disclosure controls. The member count appears beside the organization name; opening it reveals the member-country list. Disputed or suspended statuses remain separate notes and are not silently counted as confirmed members.

## Coverage limitation

The country map has more entries than the current 60-country leader snapshot. Remaining countries require a further verified data pass before their names can be populated. This is intentionally preferable to importing uncertain names. The snapshot is static and may become outdated after elections, appointments or leadership transitions.
