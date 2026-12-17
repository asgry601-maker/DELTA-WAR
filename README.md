# DELTA WAR

A lightweight, fully offline-first global strategy game prototype.

## Offline game data

The game bundles its world geography and starting datasets inside the repository:

- `data/world-map.js` — simplified world-country geometry used by the map renderer.
- `src/ai/integration/initial-economy-data.js` and `data/initial-economy-database.json` — static starting economy data.
- `src/ai/integration/initial-diplomacy-database.js` — static starting diplomacy snapshot.
- `src/ai/integration/initial-leaders-database.js` — static leader snapshot.
- All interface styles, scripts, and game logic are loaded from local project files.

The game does not download the world map at startup. The map is loaded from `data/world-map.js` before the main game script runs. No live map provider or remote API is required to start a campaign.

## Current foundation

- Dark navy interface with cyan cartographic accents.
- Lightweight 2D canvas world map with country selection, pan, and zoom.
- Country intelligence panel and campaign country selector.
- Economy and diplomacy starting snapshots stored locally.
- Local AI and simulation modules; no live AI service is required for startup.
- Main navigation for Map, Diplomacy, Economy, Military, Intelligence, and Settings.

Some systems remain prototypes or placeholders and are not yet fully connected to gameplay. Static country and leader data represents a starting snapshot, not a live feed.

## Run on Windows without internet

1. Download the repository ZIP while you have access to GitHub, then extract the entire folder.
2. Make sure Python 3 is installed (only used as a local web server; it does not connect to the internet).
3. Double-click `START.bat`.
4. Keep the local server window open while playing.

The local server listens only on `127.0.0.1` on your own computer. After the ZIP has been downloaded, DELTA WAR's game files do not need an internet connection.

Do not open only `index.html` from inside the ZIP preview. Extract the complete folder first so that all local data and scripts are present.

## Performance and compatibility

The game uses a 2D canvas renderer and simplified bundled geography to reduce startup and rendering cost on older PCs. No 3D globe or WebGL dependency is used.

## Data attribution

World geography is derived from the public-domain Natural Earth / geo-countries dataset and bundled locally in simplified form. The bundled copy is used at runtime; the original hosting site is not contacted.
