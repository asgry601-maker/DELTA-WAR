# DELTA WAR

A clean rebuild of the DELTA WAR global strategy game.

## Current foundation — Executable visual prototype

The current milestone is a fresh, lightweight 2D world-map interface.

- Dark navy ocean and interface with cyan cartographic accents.
- Equirectangular world map using Natural Earth country boundaries.
- Distinct country fills and illuminated national borders.
- Country selection by clicking the map.
- Country intelligence panel with four tabs: General, Economy, Diplomacy, and Military.
- Country flags are generated from ISO alpha-2 country codes where available.
- Country labels are drawn for all map features, with size adapting to zoom (dense labels may overlap at world scale).
- Main navigation switches between dedicated section panels instead of showing a placeholder toast.
- Header with date, time, and resource indicators.
- Bottom navigation for Map, Diplomacy, Economy, Military, Intelligence, and Settings.
- Next Turn advances the prototype calendar by five hours.

## Important prototype limits

This is an executable visual/UI milestone, not the complete strategy simulation. Economy, diplomacy, military, AI, wars, units, infrastructure, trade, and music systems are not yet connected to game logic. Their panels currently communicate that those systems are planned; displayed placeholder values are not live simulation data. Country boundary data is still fetched from Natural Earth at runtime and requires internet access.
- Mouse drag pans the map; wheel and on-screen controls zoom.
- No hex grid, ship models, maritime route planner, globe renderer, or previous HUD panels are loaded.

## Run on Windows

1. Download the repository ZIP and extract it.
2. Make sure Python 3 is installed.
3. Double-click `START.bat`.
4. Keep the local server window open while playing.

The map downloads Natural Earth country GeoJSON at runtime, so an internet connection is required for the first map load.

## Technical constraints

The project is being rebuilt as a lightweight 2D canvas map first. Keep rendering inexpensive and compatible with older Windows PCs and WebGL1-era hardware; avoid adding a 3D graphics dependency unless a later approved feature truly requires it.

## Data attribution

Country boundary data is loaded from Natural Earth Vector's 1:110m Admin 0 Countries GeoJSON. Natural Earth data is public domain.
