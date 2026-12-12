# DELTA WAR

An independent 3D world-strategy project.

## Current milestone: interactive Earth prototype

The first application scaffold is now in the repository:
- `index.html` — application entry point.
- `START.bat` — Windows launcher; starts a local HTTP server and opens the game in the default browser.
- `styles.css` — dark globe interface.
- `src/main.js` — Three.js scene, camera controls, country texture generation, and geographic click picking.
- `docs/3D_GLOBE_FOUNDATION.md` — design and architecture requirements.

### Run on Windows

1. Download the repository to your computer (Code → Download ZIP) and extract the ZIP.
2. Make sure Python 3 is installed.
3. Double-click `START.bat`.
4. The launcher starts the local server and opens the game in your default browser.
5. Keep the black server window open while playing. Close that window when you finish.

If Windows says Python was not found, install Python 3 and run `START.bat` again. The launcher supports the Python launcher command (`py -3`) or the `python` command.

Do not open `index.html` directly as a `file://` URL because the geographic data request requires HTTP.

### Prototype controls
- Drag: rotate the globe.
- Mouse wheel: zoom.
- Click: identify a land country or an ocean grid sector.

The prototype loads Three.js r126.1 and Natural Earth country GeoJSON from public CDNs, so an internet connection is currently required. Three.js r152+ requires WebGL 2; this project is pinned to r126.1 because the target legacy graphics adapter may only support WebGL 1.

### United Kingdom constituent countries

The globe now uses Natural Earth's Admin 0 Map Units layer (50m) to distinguish and select England, Scotland, Wales, and Northern Ireland independently. This is intentionally the map-units dataset, not the map-subunits dataset, because map units define the four constituent countries. Their boundaries and selection colors are painted into the existing Earth texture, so the regions remain flush with the globe and do not create raised geometry. The sovereign country layer remains in place for all other countries.

This extra layer is loaded separately; if its data source is unavailable, the rest of the globe continues to load normally.

### UK constituent-country boundaries

The United Kingdom is split using a bundled local GeoJSON file at `data/uk_constituent_regions.geojson`, derived from Natural Earth 1:110m Admin 0 Map Units (the same map scale as the base country layer). The four regions have stable game IDs:

- England — `UK-ENG`
- Scotland — `UK-SCT`
- Wales — `UK-WLS`
- Northern Ireland — `UK-NIR`

Each feature stores its geographic bounding box and an approximate area calculated from the source polygon. The local file avoids a separate runtime request for this layer. All region fills and borders are painted onto the existing globe texture, so no region is extruded.

### Country-shaped strategic land cells

The earlier global land lattice has been replaced with a country-specific tessellation. Each country (and each UK constituent country) receives its own deterministic seed layout based on its geographic footprint. A local Voronoi construction turns those seeds into irregular polygon cells; the resulting cells are clipped to that country's actual boundary, so they follow coastlines and do not cross into neighboring countries.

- Each land cell has an independent stable ID: `LAND-CELL-<OWNER>-<COMPONENT>-<INDEX>`.
- Clicking land resolves the clicked country first, then selects the nearest cell belonging only to that country. It no longer selects the whole country as the primary unit.
- The selected cell alone receives a gold texture highlight; no land is extruded from the globe.
- Small islands and narrow land areas receive a fallback cell so they remain selectable.
- The grid is generated once after geography loads and rendered as lightweight texture strokes, rather than one Three.js mesh per cell.
- The UK constituent countries receive separate cell layouts after their local boundaries load.

The cell registry exposes `window.DeltaWar.getSelectedLandHex()` and `window.DeltaWar.getLandHexAt(latitude, longitude)`. The return value includes the owning country/component and the currently available administrative-region context.

### Administrative provinces and strategic-region grouping

ADM1 province boundaries are still loaded only when the player requests them for a selected country. After loading, very small provinces are grouped with the largest directly adjacent province, using shared polygon boundary segments to establish adjacency. The original source province geometries and IDs remain intact; grouping adds a strategic-region identity instead of rewriting or deleting source boundaries.

Each clicked land cell can therefore report:
- Its owning country or constituent region.
- The source ADM1 province containing the clicked coordinate.
- The merged strategic-region ID that the province belongs to, when ADM1 data is available.

The merge threshold is currently relative to the median province area for that country (28%). Provinces without a detected shared boundary are not merged by proximity alone. This is a first-pass grouping rule and will need visual review against real country datasets before it is treated as final game balance.

### Contextual fantasy ocean hex grid

The ocean hex grid is hidden during normal globe browsing. It appears when the player clicks an ocean cell, showing the selected hex with a gold highlight. Selecting a land country or UK constituent country hides the grid again. The UI also exposes `window.DeltaWar.showOceanGrid()` and `window.DeltaWar.hideOceanGrid()` hooks so future ship-selection and maritime route-planning interactions can reveal or hide the hex overlay without changing the map renderer. Hex cells retain stable `OCEAN-HX-<column>-<row>` IDs and remain flush with the globe.

### Maritime route-planning prototype

The geographic panel includes a first-pass sea-route planner:

1. Press **Start route** to reveal the contextual ocean hex grid and enter route-planning mode.
2. Click a starting ocean hex, then click neighboring hexes in travel order. Each accepted cell receives a stable `OCEAN-HX-<column>-<row>` ID.
3. The planner rejects duplicate cells and non-adjacent jumps. Accepted cells are highlighted and connected by a dashed route line.
4. **Undo** removes the last waypoint; **Clear** cancels the draft; **Confirm** locks the route draft.
5. The route can be read by future gameplay systems through `window.DeltaWar.getSeaRoute()`, which returns ordered IDs and geographic center coordinates.

This is a route-selection prototype only: it does not yet spawn or move ships, calculate navigational hazards, or validate coast/land obstruction. Hexes and route overlays are texture-painted and remain flush with the globe.

### Maritime vessel rules and movement foundation

Maritime movement is separated by vessel role:

- **Military vessels** require a player-confirmed sequence of connected ocean hex waypoints. The existing route planner is the manual order system for these vessels.
- **Commercial and civilian vessels** do not use the player's hex-by-hex route orders. They are assigned to automatic shipping lanes made from continuous geographic waypoints and follow those lanes autonomously.

The new `src/systems/maritime.js` module provides lane registration, vessel registration, movement updates, spherical position interpolation, pause/resume, and route queries. Military vessel registration requires `hexRoute`; commercial/civilian registration requires a previously registered `laneId`. This prevents civilian traffic from accidentally entering the manual military route workflow.

The globe interface has a vessel-intelligence panel and ship-hover hooks:
- `window.DeltaWar.showVesselInfo(vesselId, mouseX, mouseY)` shows vessel identity, class, origin, destination, route policy, and a dashed great-circle route preview.
- `window.DeltaWar.hideVesselInfo()` hides the panel and route preview.

The route preview is sampled with spherical interpolation, so it follows the globe surface along the same great-circle segments used by the movement engine rather than cutting across the globe with straight normalized chords. It also handles nearly antipodal segments with a stable fallback.

### First 3D ship model

A lightweight low-poly modern frigate model is now included in `src/entities/ship-model.js`. It is built from native Three.js geometry (no external model downloads or heavy textures), with a tapered faceted hull, deck, bridge, windows, mast, and navigation lights. Its local forward axis is +Z.

The model factory is loaded before the main application. `window.DeltaWar.addShipMarker(vesselId, latitude, longitude, headingDegrees)` creates a globe-attached ship marker for an already registered maritime vessel. A small demonstration frigate is currently placed on the globe to validate scale and orientation. Hovering over it opens the vessel information panel and draws its dashed origin-to-destination route preview. The marker is synchronized to the maritime engine on every animation frame: its position follows the vessel's spherical route position and its orientation tracks the next route segment. At the final waypoint, the model preserves its final direction of travel instead of snapping to an arbitrary fallback heading. Military vessels therefore travel along their confirmed player-planned route, while commercial/civilian vessels follow their automatic lane without hex-by-hex orders. The current demo is a lightweight preview vessel; its speed is a prototype value and can be tuned later in gameplay balancing.

The deliberately simple geometry keeps polygon count and material count low for older graphics hardware. This is a stylized game model, not a detailed real-world vessel replica.

### Current limitations
This is an early visual and interaction scaffold, not the finished globe. Country shapes are currently painted into the Earth texture and identified through geographic hit-testing; independently rendered selectable land polygons and visible ocean polygon boundaries are planned for the next milestone. Aircraft and the full strategic movement/economy systems have not yet been added. One lightweight 3D ship prototype is now animated along its maritime route.

### Geographic data
Country boundary data: Natural Earth, 1:110m Admin 0 Countries. Natural Earth data is public domain. The data is fetched at runtime from the Natural Earth Vector GitHub repository.

## Development principles
- Keep the project independent; do not import code or assets from earlier projects.
- Separate geography, rendering, interaction, and interface as the prototype grows.
- Test graphics compatibility and performance on the target computer before adding expensive effects.
- Document external assets and their licenses.


### Land / water identity and ship navigation safety

The globe exposes a stable surface-classification API:
- Land regions return IDs such as `LAND-USA` or the dedicated UK constituent-region IDs.
- Water points return fine-grained `WATER-<lat-index>-<lon-index>` IDs on a 0.1-degree logical grid.
- `window.DeltaWar.getSurfaceCell(latitude, longitude)` returns the surface type, stable ID, and display name.
- `window.DeltaWar.isNavigableWater(latitude, longitude)` reports whether a coordinate is classified as water.

The maritime engine receives a land/water validator after geography loads. It rejects a vessel lane or player-planned route if any waypoint or sampled point along a great-circle segment intersects land. Route waypoints retain the exact clicked water coordinate (not just the center of the large visual hex), so players can add extra points when tracing a narrow passage. The visual strategic hex remains as a contextual overlay; it is not the navigation resolution.

The demonstration frigate now uses a route fully offshore along the West African Atlantic coast. Its rendered size has been reduced substantially so it no longer visually overwhelms coastlines or appears to sit across land. The model remains slightly above the globe surface.

Navigation collision accuracy currently depends on the Natural Earth 1:110m country polygons used by the prototype. Very small canals, rivers, and extremely narrow channels may not be represented accurately in that dataset; a dedicated higher-resolution navigable-water dataset is a later data milestone. The route validator is deliberately conservative wherever the available coastline data marks land.


### Vessel route visibility preview update

The demonstration frigate now follows a longer offshore Atlantic test route at a slower preview speed, giving the user time to observe it before it reaches its destination. Its visual scale has been increased slightly from the overly tiny collision-safe test size. Hover information is docked at the lower-left of the application instead of following the cursor, so it no longer covers the route line. The route preview uses a brighter dashed stroke and visible origin/destination endpoint markers (teal origin, amber destination).

Military vessels still stop at the final waypoint by design. The demo is a one-way preview of a player-planned military route, not a continuously looping civilian shipping lane. Reaching the destination and stopping is expected behavior; the short route in the previous preview simply completed too quickly to inspect.


### Player-directed military vessel routing

The maritime route planner is now connected to individual military vessels:
1. Click a 3D military vessel to select it.
2. Press **Start route** in the maritime planner.
3. Click consecutive water points on the globe to add ordered waypoints. Land clicks are rejected without cancelling the current draft.
4. Use Undo or Clear as needed.
5. Press Confirm to validate and assign the route to that selected vessel.

The maritime engine validates the complete proposed route before changing the vessel's current route. If validation fails, the vessel keeps its previous route. If validation succeeds, its progress resets to the first waypoint and movement begins immediately. Commercial and civilian vessels remain on their automatic shipping lanes and cannot receive manual route orders.

A headless engine test confirmed that route assignment updates the vessel path, the vessel moves along the newly assigned path, a land-crossing route is rejected, and a rejected route leaves the previous valid path intact. Browser interaction and rendering still require a local PC test.


### Queued military route changes (no teleporting)

When a new manual order is confirmed while a military vessel is already moving, the active route is not replaced immediately. The vessel completes its current route to its original final waypoint, then automatically continues from that exact endpoint onto the newly assigned route. The newly assigned route is anchored at the active route's final waypoint; its first clicked point is treated as the requested origin, and subsequent waypoints define the onward path. This preserves intermediate water waypoints while preventing the vessel from spawning at a new location.

If the vessel is idle, a new order starts from its current geographic position and proceeds through the new route's subsequent waypoints. The UI reports when an order is queued behind the current voyage. Route validation happens before the pending order is stored, so invalid water paths do not overwrite a valid queued order.

Engine simulation checks passed for: no position/path jump when the order is issued, completion at the old destination, handoff at that exact point, and continued movement toward the new destination.


### Land polygon foundation — phase 1

Land geometry is now indexed as individual polygon records rather than treating every country feature as one indivisible shape. Each Polygon or MultiPolygon component receives a stable ID in the form `LANDPOLY-<OWNER>-<INDEX>`, plus its owner country/region metadata. UK constituent regions are registered as their own polygon layer and take priority in geographic hit-testing.

The globe's land click result now reports the polygon ID where the clicked coordinate falls, while retaining the owning country name and existing flush-to-surface texture rendering. The browser API exposes:
- `window.DeltaWar.getLandPolygons()` — lightweight metadata for all registered land polygons.
- `window.DeltaWar.getLandPolygonCount()` — current polygon count.
- `window.DeltaWar.getSurfaceCell(lat, lon)` — now also includes `polygonId` for land coordinates.

This is the identity and selection-data foundation. It does not yet split countries into administrative provinces; the current source remains Natural Earth 1:110m country geometry. Higher-resolution province data and dedicated polygon border/highlight rendering are subsequent steps.


### Land polygon boundaries — phase 2

A lightweight Three.js boundary layer now renders the registered land polygon outlines directly on the globe. Each boundary is converted from longitude/latitude to spherical coordinates at a tiny offset above the Earth surface, so it follows the curvature without lifting the land area itself. The layer uses line segments and a single vertex-colored material to keep draw overhead low.

Clicking a land polygon marks its outline in a warm gold accent; other borders remain dark and subdued. The UK constituent-country layer is drawn over the sovereign UK outline, matching its higher-priority click resolution. Antimeridian-crossing edges are skipped rather than drawing unwanted lines across the globe.

The boundary layer is an initial visual implementation based on Natural Earth 1:110m geometry. It still needs browser verification on the target legacy GPU, and later province-scale data will replace/augment the current country-scale shapes.


### Land polygon selection fill — phase 3

The selected land polygon component now receives its own warm-gold fill overlay in the Earth canvas texture, in addition to the gold outline. The overlay uses the polygon record identified by the geographic hit-test, so selecting an island/component highlights that specific polygon rather than coloring every component owned by the same country. The fill is texture-painted on the existing sphere: the land remains completely flush with the globe, with no raised mesh or extrusion. Other country colors remain unchanged. This phase continues to use the current Natural Earth 1:110m geometry; administrative provinces are not yet included.


### Country administrative regions (ADM1) — first integration

The first-order administrative boundary system is now integrated as an on-demand layer. It does not download a massive world-wide province file at startup. After selecting a country, use **Load provinces** to request only that country's ADM1 geometry from the geoBoundaries gbOpen API. The simplified GeoJSON is preferred to reduce transfer size and rendering cost on older computers.

When available, the country's administrative regions are drawn as fine teal surface-hugging boundaries. Clicking a region highlights only that region in gold and reports its name and stable game ID in the geographic panel. The existing country outlines remain in place, and the land is never extruded above the globe. Loaded country datasets are cached for the current browser session; switching countries changes the active region layer.

The browser API also exposes:
- `window.DeltaWar.getAdmin1Regions()` — metadata for the active country's loaded regions.
- `window.DeltaWar.getSelectedAdmin1()` — selected administrative-region ID.

Coverage and subdivision detail vary by country. Some countries may not have an open ADM1 dataset, and source years differ. The app reports an unavailable dataset instead of inventing boundaries. The geoBoundaries gbOpen metadata supplies the source, represented year, and license; attribution must be retained when distributing the game. For example, the current Iran ADM1 record lists 33 units and a represented year of 2017. This layer is separate from the 1:110m Natural Earth country polygons and does not replace them.


### Deep-space presentation

The application backdrop now combines layered low-cost CSS nebula gradients and star points behind the transparent WebGL canvas. The existing Three.js star field and blue atmospheric rim remain in place. The effect is intentionally lightweight so the scene does not depend on large skybox textures or expensive post-processing, and the geographic UI remains above the space backdrop.
