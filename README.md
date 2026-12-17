# DELTA WAR

A lightweight, offline-first global strategy game prototype.

## Windows desktop app

The project now includes a Windows desktop shell built with Electron.

- The game opens in its own DELTA WAR window; Firefox and Python are not needed.
- The world map, country data, interface, and scripts are bundled locally.
- The desktop renderer blocks HTTP and HTTPS requests, so gameplay does not depend on an online service.
- The installer creates Start Menu and desktop shortcuts.
- The Windows target is x64.

The Windows 7-compatible build is pinned to Electron 22.3.27. Electron 22 is the final major Electron release that can run on Windows 7. This is an old, unsupported runtime and no longer receives security fixes; the desktop build is therefore intended for this offline game only, not general web browsing or online accounts.

### Build the Windows installer

A GitHub Actions workflow builds the installer when desktop-related files change on the `feature/offline-initial-economy` branch, or when manually started from the Actions tab.

The workflow artifact is named `DELTA-WAR-Windows-Installer` and contains the setup executable. Building requires internet access on the build machine to download the pinned Electron build tools; the installed game itself does not need internet access.

For a local development build, use Node.js 16 and run:

```sh
npm install
npm run dist:win
```

The installer is written to the `dist` directory.

## Offline game data

The game bundles its world geography and starting datasets inside the repository:

- `data/world-map.js` — simplified world-country geometry used by the map renderer.
- `src/ai/integration/initial-economy-data.js` and `data/initial-economy-database.json` — static starting economy data.
- `src/ai/integration/initial-diplomacy-database.js` — static starting diplomacy snapshot.
- `src/ai/integration/initial-leaders-database.js` — static leader snapshot.
- Interface styles, scripts, and game logic are loaded from local project files.

The game does not download the world map at startup. The map is loaded from `data/world-map.js` before the main game script runs. No live map provider or remote API is required to start a campaign.

## Current foundation

- Dark navy interface with cyan cartographic accents.
- Lightweight 2D canvas world map with country selection, pan, and zoom.
- Country intelligence panel and campaign country selector.
- Economy and diplomacy starting snapshots stored locally.
- Local AI and simulation modules; no live AI service is required for startup.
- Main navigation for Map, Diplomacy, Economy, Military, Intelligence, and Settings.

Some systems remain prototypes or placeholders and are not yet fully connected to gameplay. Static country and leader data represents a starting snapshot, not a live feed.

## Browser development fallback

For browser-based development, extract the complete repository ZIP and run `START.bat`. This fallback uses Python 3 as a local web server. The desktop installer does not use this launcher.

## Performance and compatibility

The game uses a 2D canvas renderer and simplified bundled geography to reduce startup and rendering cost on older PCs. No 3D globe or WebGL dependency is used. Electron adds desktop-runtime memory overhead, so the desktop build still needs testing on the target PC.

## Data attribution

World geography is derived from the public-domain Natural Earth / geo-countries dataset and bundled locally in simplified form. The bundled copy is used at runtime; the original hosting site is not contacted.
