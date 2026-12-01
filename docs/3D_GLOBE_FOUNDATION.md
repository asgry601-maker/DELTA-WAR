# DELTA WAR — 3D Globe Foundation

## Project status
New, independent project. No source code or assets are inherited from earlier projects.

## Visual reference
The user-provided Earth image is the primary visual reference:
- Deep blue oceans with natural texture.
- Textured land with distinct country colors.
- Clearly visible country borders.
- A luminous atmospheric rim and dark space background.

## Core design requirement
The globe is an interactive 3D geographic environment, not a decorative image. Both land and ocean must be divided into independently selectable polygon regions with stable geographic identifiers.

## First milestone
1. Establish the application and rendering architecture.
2. Render a rotatable, zoomable 3D Earth.
3. Add Earth surface textures, lighting, and atmosphere.
4. Load geographic data and generate selectable land polygons.
5. Generate selectable ocean polygons.
6. Implement accurate picking, hover/selection highlighting, and geographic coordinates.
7. Test performance and browser/GPU compatibility.

## Future extension points
- 3D visual assets such as ships, aircraft, satellites, and other units.
- Route display and movement animation over the spherical surface.
- Additional geographic detail and map layers.
- Visual effects and configurable graphics quality.

## Initial technical direction
- JavaScript modules and Three.js.
- Geographic data separated from rendering and interaction code.
- Polygon geometry generated from geographic data, not painted-on borders.
- Raycasting/picking mapped to stable geographic region IDs.
- Progressive rendering and early compatibility tests, including WebGL 1 where feasible.

## Engineering rules
- Keep rendering, geographic data, interaction, and UI in separate modules.
- Verify the base globe and polygon selection before adding complex assets.
- Test each milestone on the target browser and computer.
- Document third-party assets and their licenses.
- Use small, reviewable commits with clear messages.
