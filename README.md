# DELTA WAR

An independent 3D world-strategy project.

## Current milestone: interactive Earth prototype

The first application scaffold is now in the repository:
- `index.html` — application entry point.
- `styles.css` — dark globe interface.
- `src/main.js` — Three.js scene, camera controls, country texture generation, and geographic click picking.
- `docs/3D_GLOBE_FOUNDATION.md` — design and architecture requirements.

### Prototype controls
- Drag: rotate the globe.
- Mouse wheel: zoom.
- Click: identify a land country or an ocean grid sector.

### Run locally
Serve the repository directory through a local HTTP server, then open the served page in a browser. Do not open `index.html` directly as a `file://` URL because the geographic data request requires HTTP.

The prototype loads Three.js and Natural Earth country GeoJSON from their public CDNs, so an internet connection is currently required.

### Current limitations
This is an early visual and interaction scaffold, not the finished globe. Country shapes are currently painted into the Earth texture and identified through geographic hit-testing; independently rendered selectable land polygons and visible ocean polygon boundaries are planned for the next milestone. No ships, aircraft, or movement systems have been added yet.

### Geographic data
Country boundary data: Natural Earth, 1:110m Admin 0 Countries. Natural Earth data is public domain. The data is fetched at runtime from the Natural Earth Vector GitHub repository.

## Development principles
- Keep the project independent; do not import code or assets from earlier projects.
- Separate geography, rendering, interaction, and interface as the prototype grows.
- Test graphics compatibility and performance on the target computer before adding expensive effects.
- Document external assets and their licenses.
