(function () {
  "use strict";

  const view = document.getElementById("globe-view");
  const statusEl = document.getElementById("load-status");
  const errorEl = document.getElementById("error-message");
  const ui = {
    name: document.getElementById("region-name"),
    type: document.getElementById("region-type"),
    id: document.getElementById("region-id"),
    lat: document.getElementById("region-lat"),
    lon: document.getElementById("region-lon"),
    routeStatus: document.getElementById("route-status"),
    routeStart: document.getElementById("route-start"),
    routeUndo: document.getElementById("route-undo"),
    routeClear: document.getElementById("route-clear"),
    routeConfirm: document.getElementById("route-confirm"),
    vesselPanel: document.getElementById("vessel-inspector"),
    vesselName: document.getElementById("vessel-name"),
    vesselClass: document.getElementById("vessel-class"),
    vesselOrigin: document.getElementById("vessel-origin"),
    vesselDestination: document.getElementById("vessel-destination"),
    vesselRouteType: document.getElementById("vessel-route-type"),
    adminLoad: document.getElementById("admin-load"),
    adminStatus: document.getElementById("admin-status")
  };

  if (!window.THREE) {
    showError("Three.js could not load. Check the internet connection and reload.");
    return;
  }

  const THREE = window.THREE;
  const scene = new THREE.Scene();
  const initialAspect = Math.max(0.5, view.clientWidth / Math.max(1, view.clientHeight));
  const initialHalfWidth = Math.max(1, initialAspect / 2);
  const initialHalfHeight = initialHalfWidth / initialAspect;
  const camera = new THREE.OrthographicCamera(
    -initialHalfWidth, initialHalfWidth, initialHalfHeight, -initialHalfHeight, 0.1, 100
  );
  camera.position.set(0, 0, 4);
  camera.zoom = 1;
  camera.updateProjectionMatrix();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (error) {
    showError("This browser or graphics adapter could not create a WebGL renderer.");
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(view.clientWidth, view.clientHeight);
  renderer.setClearColor(0x000000, 0);
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  view.appendChild(renderer.domElement);

  const globe = new THREE.Group();
  scene.add(globe);

  scene.add(new THREE.AmbientLight(0x9dbbd8, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.55);
  sun.position.set(-3, 2, 4);
  scene.add(sun);

  const earthMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  // Equirectangular world map: 360° longitude by 180° latitude (2:1).
  const earth = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), earthMaterial);
  earth.name = "earth";
  globe.add(earth);

  const starPositions = [];
  for (let i = 0; i < 850; i++) {
    const radius = 7 + Math.random() * 18;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPositions.push(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta)
    );
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
  scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0x9fc9ed, size: 0.018, transparent: true, opacity: 0.65 })));

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let countryFeatures = [];
  let ukSubunitFeatures = [];
  const landPolygonRegistry = window.DeltaWarLandPolygons.create();
  const landCellRegistry = window.DeltaWarLandCells.create();
  let landBoundaryObject = null;
  let selectedAdmin1Id = null;
  let selectedStrategicRegionId = null;
  let selectedLandHex = null;
  let adminLoadRequestId = 0;
  let selectedLandPolygonId = null;
  let selectedCountryId = null;
  let selectedUkSubunitId = null;
  let selectedOceanCell = null;
  let oceanGridVisible = false;
  let seaRouteMode = false;
  let seaRouteConfirmed = false;
  let seaRouteCells = [];
  let selectedVesselId = null;
  let vesselRouteLine = null;
  let dragging = false;
  let pointerDown = null;
  let moved = false;
  let panX = 0;
  let panY = 0;
  let zoom = 1;

  function applyMapPan() {
    const aspect = view.clientWidth / Math.max(1, view.clientHeight);
    const baseHalfWidth = Math.max(1, aspect / 2);
    const baseHalfHeight = baseHalfWidth / aspect;
    const maxPanX = Math.max(0, 1 - 1 / zoom);
    const maxPanY = Math.max(0, 0.5 - 0.5 / zoom);
    panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
    panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
    globe.position.set(panX, panY, 0);
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.style.display = "block";
    statusEl.textContent = "INITIALIZATION ERROR";
  }

  function geoBoundaryVector(lon, lat, depth) {
    return [lon / 180, lat / 90, depth || 0.003];
  }

  // Draws each land polygon outline as lightweight surface-hugging line segments.
  // No polygon mesh is raised or extruded from the Earth.
  function rebuildLandBoundaries() {
    if (landBoundaryObject) {
      globe.remove(landBoundaryObject);
      landBoundaryObject.geometry.dispose();
      landBoundaryObject.material.dispose();
      landBoundaryObject = null;
    }
    const positions = [];
    const colors = [];
    const normalColor = new THREE.Color(0x071522);
    const selectedColor = new THREE.Color(0xffd06a);

    function addFeatureBoundaries(feature, layer) {
      const geometry = feature.geometry;
      if (!geometry) return;
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] :
        geometry.type === "MultiPolygon" ? geometry.coordinates : [];
      const props = feature.properties || {};
      const owner = layer === "uk" ? (props.id || feature.id || "UK-REGION") :
        (props.ISO_A3 || props.ADM0_A3 || "LAND");
      polygons.forEach(function (rings, polygonIndex) {
        const polygonId = "LANDPOLY-" + owner + "-" + String(polygonIndex + 1).padStart(3, "0");
        const color = polygonId === selectedLandPolygonId ? selectedColor : normalColor;
        (rings || []).forEach(function (ring) {
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1], b = ring[i];
            if (Math.abs(b[0] - a[0]) > 180) continue;
            const va = geoBoundaryVector(a[0], a[1]);
            const vb = geoBoundaryVector(b[0], b[1]);
            positions.push(va[0], va[1], va[2], vb[0], vb[1], vb[2]);
            for (let k = 0; k < 2; k++) colors.push(color.r, color.g, color.b);
          }
        });
      });
    }

    // Country and UK outlines are already rendered in the map texture. Do not duplicate them
    // with a second 3D line layer: that produced ghost/double coastlines on the flat map.

    // Only the currently selected country's ADM1 dataset is kept active.
    // These borders are loaded on demand, avoiding a large global download at startup.
    const adminFeatures = window.DeltaWarAdminBoundaries ? window.DeltaWarAdminBoundaries.listFeatures() : [];
    const adminEdgeOwners = Object.create(null);
    function adminEdgeKey(a, b) {
      const ak = Number(a[0]).toFixed(4) + "," + Number(a[1]).toFixed(4);
      const bk = Number(b[0]).toFixed(4) + "," + Number(b[1]).toFixed(4);
      return ak < bk ? ak + "|" + bk : bk + "|" + ak;
    }
    adminFeatures.forEach(function (feature, featureIndex) {
      const geometry = feature.geometry;
      if (!geometry) return;
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] :
        geometry.type === "MultiPolygon" ? geometry.coordinates : [];
      polygons.forEach(function (rings) {
        (rings || []).forEach(function (ring) {
          for (let i = 1; i < ring.length; i++) {
            const key = adminEdgeKey(ring[i - 1], ring[i]);
            if (!adminEdgeOwners[key]) adminEdgeOwners[key] = [];
            adminEdgeOwners[key].push(featureIndex);
          }
        });
      });
    });
    adminFeatures.forEach(function (feature, featureIndex) {
      const geometry = feature.geometry;
      if (!geometry) return;
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] :
        geometry.type === "MultiPolygon" ? geometry.coordinates : [];
      const meta = feature.__deltaAdmin || {};
      const color = new THREE.Color(0x397f9a);
      polygons.forEach(function (rings) {
        (rings || []).forEach(function (ring) {
          for (let i = 1; i < ring.length; i++) {
            const a = ring[i - 1], b = ring[i];
            if (Math.abs(b[0] - a[0]) > 180) continue;
            const owners = adminEdgeOwners[adminEdgeKey(a, b)] || [];
            const hiddenInsideMergedRegion = owners.some(function (ownerIndex) {
              if (ownerIndex === featureIndex) return false;
              const otherMeta = adminFeatures[ownerIndex].__deltaAdmin || {};
              return !!meta.strategicRegionId && meta.strategicRegionId === otherMeta.strategicRegionId;
            });
            if (hiddenInsideMergedRegion) continue;
            const va = geoBoundaryVector(a[0], a[1], 0.006);
            const vb = geoBoundaryVector(b[0], b[1], 0.006);
            positions.push(va[0], va[1], va[2], vb[0], vb[1], vb[2]);
            for (let k = 0; k < 2; k++) colors.push(color.r, color.g, color.b);
          }
        });
      });
    });
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
      depthWrite: false
    });
    landBoundaryObject = new THREE.LineSegments(geometry, material);
    landBoundaryObject.name = "land-polygon-boundaries";
    landBoundaryObject.renderOrder = 2;
    globe.add(landBoundaryObject);
  }

  function mapX(lon, width) { return ((lon + 180) / 360) * width; }
  function mapY(lat, height) { return ((90 - lat) / 180) * height; }

  function stableColor(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
    const palette = ["#537b67", "#8c6950", "#657e9a", "#a17b45", "#80638d", "#527f83", "#9a5d50", "#78864e", "#65718c"];
    return palette[Math.abs(hash) % palette.length];
  }

  function drawRing(ctx, ring, width, height) {
    if (!ring || !ring.length) return;
    ctx.moveTo(mapX(ring[0][0], width), mapY(ring[0][1], height));
    for (let i = 1; i < ring.length; i++) {
      const previous = ring[i - 1][0];
      const current = ring[i][0];
      // Avoid drawing a long line across the map at the antimeridian.
      if (Math.abs(current - previous) > 180) {
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(mapX(current, width), mapY(ring[i][1], height));
      } else {
        ctx.lineTo(mapX(current, width), mapY(ring[i][1], height));
      }
    }
    ctx.closePath();
  }

  function ringsOf(geometry) {
    if (!geometry) return [];
    if (geometry.type === "Polygon") return geometry.coordinates || [];
    if (geometry.type === "MultiPolygon") return (geometry.coordinates || []).reduce((all, polygon) => all.concat(polygon), []);
    return [];
  }

  const OCEAN_HEX_RADIUS_DEG = 6;
  const OCEAN_HEX_HALF_HEIGHT_DEG = Math.sqrt(3) * OCEAN_HEX_RADIUS_DEG / 2;
  const OCEAN_HEX_ROW_STEP_DEG = Math.sqrt(3) * OCEAN_HEX_RADIUS_DEG;
  const OCEAN_HEX_COL_STEP_DEG = 1.5 * OCEAN_HEX_RADIUS_DEG;

  function oceanHexCell(lat, lon) {
    const x = lon + 180;
    const y = 90 - lat;
    const baseCol = Math.round(x / OCEAN_HEX_COL_STEP_DEG);
    const baseRow = Math.round(y / OCEAN_HEX_ROW_STEP_DEG);
    for (let dc = -2; dc <= 2; dc++) {
      const col = baseCol + dc;
      const offset = (Math.abs(col) % 2) * OCEAN_HEX_HALF_HEIGHT_DEG;
      for (let dr = -2; dr <= 2; dr++) {
        const row = baseRow + dr;
        const cx = col * OCEAN_HEX_COL_STEP_DEG;
        const cy = row * OCEAN_HEX_ROW_STEP_DEG + offset;
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        const r = OCEAN_HEX_RADIUS_DEG;
        if (dx <= r && dy <= OCEAN_HEX_HALF_HEIGHT_DEG &&
            Math.sqrt(3) * dx + dy <= Math.sqrt(3) * r) {
          return {
            col: col,
            row: row,
            id: "OCEAN-HX-" + col + "-" + row,
            centerLon: cx - 180,
            centerLat: 90 - cy
          };
        }
      }
    }
    return null;
  }

  function traceOceanHex(ctx, cell, width, height) {
    const r = OCEAN_HEX_RADIUS_DEG;
    const halfH = OCEAN_HEX_HALF_HEIGHT_DEG;
    const cx = mapX(cell.centerLon, width);
    const cy = mapY(cell.centerLat, height);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const x = cx + Math.cos(angle) * r * width / 360;
      const y = cy + Math.sin(angle) * halfH * height / 180;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function traceLandCell(ctx, cell, width, height) {
    var polygon = cell.polygon || [];
    if (polygon.length < 3) return;
    for (var i = 0; i < polygon.length; i++) {
      var x = mapX(polygon[i][0], width);
      var y = mapY(polygon[i][1], height);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawCountryLandCells(ctx, width, height, selectedCell) {
    if (!landCellRegistry) return;
    var components = landCellRegistry.getCountries();
    components.forEach(function (component) {
      ctx.save();
      ctx.beginPath();
      (component.rings || []).forEach(function (ring) {
        drawRing(ctx, ring, width, height);
      });
      try { ctx.clip("evenodd"); } catch (error) { ctx.clip(); }

      ctx.lineWidth = 0.9;
      ctx.strokeStyle = "rgba(63,190,220,0.22)";
      ctx.beginPath();
      component.cells.forEach(function (cell) {
        traceLandCell(ctx, cell, width, height);
      });
      ctx.stroke();

      if (selectedCell && component.cells.some(function (cell) { return cell.id === selectedCell.id; })) {
        var match = component.cells.filter(function (cell) { return cell.id === selectedCell.id; })[0];
        if (match) {
          ctx.beginPath();
          traceLandCell(ctx, match, width, height);
          ctx.fillStyle = "rgba(255,190,75,0.48)";
          ctx.fill();
          ctx.strokeStyle = "#ffe09a";
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  }

  function makeEarthTexture(features, selectedCountry, selectedOcean, ukFeatures, selectedUkSubunit, showOceanGrid, routeCells, selectedPolygonId, selectedAdminId, selectedHex) {
    const width = 2048;
    const height = 1024;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const ocean = ctx.createLinearGradient(0, 0, 0, height);
    ocean.addColorStop(0, "#020b18");
    ocean.addColorStop(0.5, "#03182b");
    ocean.addColorStop(1, "#010711");
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, width, height);

    // Subtle ocean texture, kept intentionally inexpensive for older GPUs.
    // Deterministic ocean grain: selection redraws no longer reshuffle the sea texture.
    let noiseSeed = 74291;
    function oceanRandom() {
      noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
      return noiseSeed / 4294967296;
    }
    for (let i = 0; i < 9000; i++) {
      const x = oceanRandom() * width;
      const y = oceanRandom() * height;
      ctx.fillStyle = i % 3 ? "rgba(31,130,177,0.055)" : "rgba(0,3,12,0.12)";
      ctx.fillRect(x, y, 1 + oceanRandom() * 5, 1 + oceanRandom() * 2);
    }

    // Fantasy hexes are a contextual overlay: hidden during normal globe browsing.
    // They appear only after a water click or when a future ship interaction requests them.
    if (showOceanGrid) {
      ctx.save();
      ctx.strokeStyle = "rgba(65,178,218,0.18)";
      ctx.lineWidth = 1.05;
      const maxCol = Math.ceil(360 / OCEAN_HEX_COL_STEP_DEG) + 2;
      const maxRow = Math.ceil(180 / OCEAN_HEX_ROW_STEP_DEG) + 2;
      for (let col = -1; col <= maxCol; col++) {
        const offset = (Math.abs(col) % 2) * OCEAN_HEX_HALF_HEIGHT_DEG;
        for (let row = -1; row <= maxRow; row++) {
          const cell = {
            centerLon: -180 + col * OCEAN_HEX_COL_STEP_DEG,
            centerLat: 90 - (row * OCEAN_HEX_ROW_STEP_DEG + offset)
          };
          traceOceanHex(ctx, cell, width, height);
          ctx.stroke();
        }
      }
      ctx.restore();

      if ((routeCells || []).length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = "rgba(91,225,207,0.95)";
        ctx.lineWidth = 2.4;
        if (ctx.setLineDash) ctx.setLineDash([7, 4]);
        let started = false;
        for (let i = 0; i < routeCells.length; i++) {
          const cell = routeCells[i];
          if (i > 0) {
            let deltaLon = cell.centerLon - routeCells[i - 1].centerLon;
            if (Math.abs(deltaLon) > 180) {
              started = false;
            }
          }
          const x = mapX(cell.centerLon, width);
          const y = mapY(cell.centerLat, height);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      (routeCells || []).forEach(function (cell, index) {
        ctx.save();
        traceOceanHex(ctx, cell, width, height);
        ctx.fillStyle = index === (routeCells.length - 1) ? "rgba(255,190,75,0.48)" : "rgba(67,190,173,0.28)";
        ctx.fill();
        ctx.strokeStyle = index === (routeCells.length - 1) ? "#ffd36b" : "#65d6c5";
        ctx.lineWidth = index === (routeCells.length - 1) ? 2.8 : 1.8;
        ctx.stroke();
        ctx.restore();
      });
      if (selectedOcean && !(routeCells || []).some(function (cell) { return cell.id === selectedOcean.id; })) {
        ctx.save();
        traceOceanHex(ctx, selectedOcean, width, height);
        ctx.fillStyle = "rgba(255,190,75,0.34)";
        ctx.fill();
        ctx.strokeStyle = "#ffd36b";
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();
      }
    }

    features.forEach(function (feature) {
      const name = feature.properties.ADMIN || feature.properties.NAME || feature.properties.name || "Unknown";
      const rings = ringsOf(feature.geometry);
      const iso = feature.properties.ISO_A3 || feature.properties.ADM0_A3 || "LAND";
      ctx.fillStyle = "#020811";
      ctx.strokeStyle = "rgba(38,205,235,0.94)";
      ctx.lineWidth = 1.55;
      ctx.shadowColor = "rgba(0,190,235,0.72)";
      ctx.shadowBlur = 4;
      ctx.lineJoin = "round";
      ctx.beginPath();
      rings.forEach(function (ring) { drawRing(ctx, ring, width, height); });
      try { ctx.fill("evenodd"); } catch (error) { ctx.fill(); }
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

    // Country labels: restrained, spaced capitals like the reference strategy-map HUD.
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(220,246,255,0.9)";
    ctx.shadowColor = "rgba(28,195,235,0.55)";
    ctx.shadowBlur = 5;
    features.forEach(function (feature) {
      const props = feature.properties || {};
      const label = String(props.ADMIN || props.NAME || props.name || "").toUpperCase();
      if (!label || label.length > 27) return;
      const polygons = feature.geometry && feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] :
        feature.geometry && feature.geometry.type === "MultiPolygon" ? feature.geometry.coordinates : [];
      let chosen = null, chosenArea = 0;
      polygons.forEach(function (rings) {
        if (!rings || !rings.length) return;
        const outer = rings[0];
        let minX=180,maxX=-180,minY=90,maxY=-90,sumX=0,sumY=0;
        outer.forEach(function (p) { minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);sumX+=p[0];sumY+=p[1]; });
        const area=(maxX-minX)*(maxY-minY);
        if (area>chosenArea) { chosenArea=area; chosen={rings:rings,lon:sumX/outer.length,lat:sumY/outer.length,area:area}; }
      });
      if (!chosen || chosen.area < 18 || !pointInRing(chosen.lon,chosen.lat,chosen.rings[0])) return;
      const size = chosen.area > 1700 ? 13 : chosen.area > 500 ? 10 : chosen.area > 100 ? 8 : 6;
      ctx.font = "600 " + size + "px Arial";
      ctx.letterSpacing = "2px";
      ctx.fillText(label, mapX(chosen.lon,width), mapY(chosen.lat,height));
    });
    ctx.restore();

    // Draw the four constituent countries of the UK over the sovereign UK polygon.
    // These are texture-painted on the same sphere surface (no mesh extrusion).
    (ukFeatures || []).forEach(function (feature) {
      const props = feature.properties || {};
      const name = props.display_name || props.name || "UK region";
      const regionId = props.id || feature.id || name;
      const regionColors = {
        "UK-ENG": "#d8c7a6",
        "UK-SCT": "#9eb8a4",
        "UK-WLS": "#d2a4a0",
        "UK-NIR": "#9eb7c9"
      };
      ctx.fillStyle = selectedUkSubunit === regionId ? "#173b4a" : "#020811";
      ctx.strokeStyle = selectedUkSubunit === regionId ? "#ffd36b" : "rgba(38,205,235,0.96)";
      ctx.lineWidth = 1.7;
      ctx.shadowColor = "rgba(0,190,235,0.72)";
      ctx.shadowBlur = 4;
      ringsOf(feature.geometry).forEach(function (ring) {
        ctx.beginPath();
        drawRing(ctx, ring, width, height);
        ctx.fill();
        ctx.stroke();
      });
      ctx.shadowBlur = 0;
    });

    // Strategic land hexes are always visible on land, clipped precisely to coastlines.
    // The lattice is texture-painted on the sphere and remains flush with the surface.
    drawCountryLandCells(ctx, width, height, selectedHex);

    // ADM1 remains contextual metadata; the selected strategic unit is the
    // individual land hex, not the entire province polygon.

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    if ("colorSpace" in texture) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const crosses = ((yi > lat) !== (yj > lat)) &&
        (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 0.0000001) + xi);
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function pointInFeature(lon, lat, feature) {
    const geometry = feature.geometry;
    if (!geometry) return false;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] :
      geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    for (let p = 0; p < polygons.length; p++) {
      const polygon = polygons[p];
      if (!polygon.length || !pointInRing(lon, lat, polygon[0])) continue;
      let inHole = false;
      for (let h = 1; h < polygon.length; h++) {
        if (pointInRing(lon, lat, polygon[h])) { inHole = true; break; }
      }
      if (!inHole) return true;
    }
    return false;
  }

  function findCountry(lon, lat) {
    for (let i = 0; i < countryFeatures.length; i++) {
      if (pointInFeature(lon, lat, countryFeatures[i])) return countryFeatures[i];
    }
    return null;
  }

  function normalizeLongitude(lon) {
    return ((lon + 180 + 360) % 360) - 180;
  }

  function findLandFeature(lon, lat) {
    const normalizedLon = normalizeLongitude(lon);
    for (let i = 0; i < countryFeatures.length; i++) {
      if (pointInFeature(normalizedLon, lat, countryFeatures[i])) return countryFeatures[i];
    }
    return null;
  }

  function isWaterCoordinate(lat, lon) {
    return !findLandFeature(lon, lat);
  }

  function waterCellId(lat, lon) {
    const latIndex = Math.floor((lat + 90) * 10);
    const lonIndex = Math.floor((normalizeLongitude(lon) + 180) * 10);
    return "WATER-" + latIndex + "-" + lonIndex;
  }

  function getSurfaceCell(lat, lon) {
    const uk = findUKSubunit(normalizeLongitude(lon), lat);
    if (uk) {
      const props = uk.properties || {};
      const id = props.id || uk.id || props.name || "UK-REGION";
      return { type: "land", id: "LAND-" + id, name: props.display_name || props.name || id };
    }
    const land = findLandFeature(lon, lat);
    if (land) {
      const props = land.properties || {};
      const iso = props.ISO_A3 || props.ADM0_A3 || "LAND";
      return { type: "land", id: "LAND-" + iso, name: props.ADMIN || props.NAME || props.name || iso };
    }
    return { type: "water", id: waterCellId(lat, lon), name: "Open water" };
  }

  function findUKSubunit(lon, lat) {
    for (let i = 0; i < ukSubunitFeatures.length; i++) {
      if (pointInFeature(lon, lat, ukSubunitFeatures[i])) return ukSubunitFeatures[i];
    }
    return null;
  }

  function vectorToLatLon(point) {
    const p = point.clone().normalize();
    const lat = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(p.y, -1, 1)));
    // SphereGeometry's longitude orientation: texture longitude 0° is +X, and east runs toward -Z.
    const lon = THREE.MathUtils.radToDeg(Math.atan2(-p.z, p.x));
    return { lat: lat, lon: lon };
  }

  function formatCoord(value) {
    return Math.abs(value).toFixed(2) + "° " + (value >= 0 ? (value === 0 ? "" : "") : "");
  }

  function setRegion(name, type, id, lat, lon) {
    ui.name.textContent = name;
    ui.type.textContent = type;
    ui.id.textContent = id;
    ui.lat.textContent = Math.abs(lat).toFixed(2) + "° " + (lat >= 0 ? "N" : "S");
    ui.lon.textContent = Math.abs(lon).toFixed(2) + "° " + (lon >= 0 ? "E" : "W");
  }

  // Selection is painted into the globe texture; regions are never extruded.
  function refreshSelectionTexture() {
    const oldMap = earthMaterial.map;
    earthMaterial.map = makeEarthTexture(countryFeatures, selectedCountryId, selectedOceanCell, ukSubunitFeatures, selectedUkSubunitId, oceanGridVisible, seaRouteCells, selectedLandPolygonId, selectedAdmin1Id, selectedLandHex);
    earthMaterial.needsUpdate = true;
    if (oldMap) oldMap.dispose();
  }

  function updateAdminControls() {
    const canLoad = !!(selectedCountryId || selectedUkSubunitId);
    if (ui.adminLoad) ui.adminLoad.disabled = !canLoad;
    if (ui.adminStatus && !canLoad) ui.adminStatus.textContent = "Select a country first";
  }

  async function loadSelectedAdminBoundaries() {
    const code = selectedCountryId || (selectedUkSubunitId ? "GBR" : "");
    if (!code || !window.DeltaWarAdminBoundaries) return;
    const requestId = ++adminLoadRequestId;
    if (ui.adminLoad) ui.adminLoad.disabled = true;
    if (ui.adminStatus) ui.adminStatus.textContent = "Loading administrative regions…";
    try {
      const result = await window.DeltaWarAdminBoundaries.loadCountry(code);
      const currentCode = selectedCountryId || (selectedUkSubunitId ? "GBR" : "");
      if (currentCode !== code) {
        window.DeltaWarAdminBoundaries.setActiveCountry(currentCode);
        return;
      }
      selectedAdmin1Id = null;
      selectedStrategicRegionId = null;
      rebuildLandBoundaries();
      refreshSelectionTexture();
      if (ui.adminStatus) ui.adminStatus.textContent = result.count + " provinces · " + (result.strategicRegions ? result.strategicRegions.count : result.count) + " strategic regions";
    } catch (error) {
      if (requestId === adminLoadRequestId && ui.adminStatus) ui.adminStatus.textContent = error.message || "ADM1 data unavailable";
    } finally {
      if (requestId === adminLoadRequestId) {
        updateAdminControls();
        if (ui.adminLoad) ui.adminLoad.disabled = !(selectedCountryId || selectedUkSubunitId);
      }
    }
  }

  function updateRouteUI(message) {
    if (ui.routeStatus) {
      const state = seaRouteConfirmed ? "CONFIRMED" : (seaRouteMode ? "ROUTE PLANNING" : "INACTIVE");
      ui.routeStatus.textContent = message || (state + " · " + seaRouteCells.length + " HEXES");
    }
    if (ui.routeUndo) ui.routeUndo.disabled = seaRouteCells.length === 0;
    if (ui.routeClear) ui.routeClear.disabled = seaRouteCells.length === 0 && !seaRouteMode;
    if (ui.routeConfirm) ui.routeConfirm.disabled = seaRouteCells.length < 2 || seaRouteConfirmed;
  }

  function oceanHexesAdjacent(a, b) {
    if (!a || !b || a.id === b.id) return false;
    let dx = b.centerLon - a.centerLon;
    if (dx > 180) dx -= 360;
    if (dx < -180) dx += 360;
    const dy = b.centerLat - a.centerLat;
    return Math.sqrt(dx * dx + dy * dy) <= OCEAN_HEX_RADIUS_DEG * 1.85;
  }

  function appendRouteHex(hex, clickedLat, clickedLon) {
    // The displayed hex is a strategic overlay; store the exact click coordinate
    // as the navigation waypoint so narrow channels can be traced with extra clicks.
    const waypointLat = typeof clickedLat === "number" ? clickedLat : hex.centerLat;
    const waypointLon = normalizeLongitude(typeof clickedLon === "number" ? clickedLon : hex.centerLon);
    const waterId = waterCellId(waypointLat, waypointLon);
    const routePoint = {
      id: waterId,
      gridId: hex.id,
      centerLat: waypointLat,
      centerLon: waypointLon
    };
    if (!isWaterCoordinate(routePoint.centerLat, routePoint.centerLon)) {
      updateRouteUI("LAND BLOCKS THIS WATER CELL");
      return;
    }
    const existing = seaRouteCells.some(function (cell) { return cell.id === routePoint.id; });
    if (existing) {
      updateRouteUI("WATER CELL ALREADY IN ROUTE");
      return;
    }
    if (seaRouteCells.length && !oceanHexesAdjacent(seaRouteCells[seaRouteCells.length - 1], routePoint)) {
      updateRouteUI("SELECT A NEIGHBORING WATER CELL");
      return;
    }
    seaRouteCells.push(routePoint);
    selectedOceanCell = hex;
    refreshSelectionTexture();
    updateRouteUI();
  }

  function selectAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(earth, false);
    if (!hits.length) return;

    const localPoint = globe.worldToLocal(hits[0].point.clone());
    const lon = Math.max(-180, Math.min(180, localPoint.x * 180));
    const lat = Math.max(-90, Math.min(90, localPoint.y * 90));
    if (seaRouteMode && !isWaterCoordinate(lat, lon)) {
      updateRouteUI("LAND BLOCKED · CHOOSE A WATER POINT");
      return;
    }
    const ukSubunit = findUKSubunit(lon, lat);
    const country = ukSubunit ? null : findCountry(lon, lat);
    const activeAdminCountry = ukSubunit ? "GBR" : (country ? (country.properties.ISO_A3 || country.properties.ADM0_A3 || "") : "");
    if (activeAdminCountry && window.DeltaWarAdminBoundaries) {
      window.DeltaWarAdminBoundaries.setActiveCountry(activeAdminCountry);
    }
    if (ui.adminStatus) {
      const loadedForSelection = activeAdminCountry &&
        window.DeltaWarAdminBoundaries.getActiveCountry() === activeAdminCountry &&
        window.DeltaWarAdminBoundaries.getCount() > 0;
      ui.adminStatus.textContent = loadedForSelection
        ? window.DeltaWarAdminBoundaries.getCount() + " regions loaded · click a region"
        : (activeAdminCountry ? "ADM1 boundaries not loaded" : "Select a country first");
    }
    const adminHit = activeAdminCountry && window.DeltaWarAdminBoundaries
      ? window.DeltaWarAdminBoundaries.findAt(lon, lat) : null;
    selectedAdmin1Id = adminHit ? adminHit.id : null;
    selectedStrategicRegionId = adminHit ? adminHit.strategicRegionId : null;
    const landPolygon = landPolygonRegistry.findAt(lon, lat);
    selectedLandPolygonId = null;
    rebuildLandBoundaries();
    updateAdminControls();

    if (ukSubunit) {
      const props = ukSubunit.properties || {};
      const name = props.display_name || props.name || "UK constituent country";
      const id = props.id || ukSubunit.id || name;
      selectedCountryId = null;
      selectedUkSubunitId = id;
      selectedLandHex = landCellRegistry.findAt(lon, lat, id);
      selectedOceanCell = null;
      oceanGridVisible = false;
      seaRouteMode = false;
      seaRouteConfirmed = false;
      seaRouteCells = [];
      refreshSelectionTexture();
      updateRouteUI();
      const polygon = landPolygon && landPolygon.layer === "uk" ? landPolygon : null;
      setRegion("Land hex · " + (adminHit ? (adminHit.strategicRegionName || adminHit.name) : name), adminHit ? "LAND HEX · UNITED KINGDOM · ADMIN 1" : "LAND HEX · UNITED KINGDOM", selectedLandHex ? selectedLandHex.id : (polygon ? polygon.id : "LAND-" + id), lat, lon);
    } else if (country) {
      selectedCountryId = country.properties.ISO_A3 || country.properties.ADM0_A3 || "LAND";
      selectedUkSubunitId = null;
      selectedLandHex = landCellRegistry.findAt(lon, lat, selectedCountryId);
      selectedOceanCell = null;
      oceanGridVisible = false;
      seaRouteMode = false;
      seaRouteConfirmed = false;
      seaRouteCells = [];
      refreshSelectionTexture();
      updateRouteUI();
      const name = country.properties.ADMIN || country.properties.NAME || country.properties.name || "Land region";
      const iso = country.properties.ISO_A3 || country.properties.ADM0_A3 || "LAND";
      setRegion("Land hex · " + (adminHit ? adminHit.name : name), adminHit ? "LAND HEX · ADMIN 1 · " + name : "LAND HEX · " + name, selectedLandHex ? selectedLandHex.id : (landPolygon ? landPolygon.id : "LAND-" + iso), lat, lon);
    } else {
      const hex = oceanHexCell(lat, lon);
      selectedCountryId = null;
      selectedUkSubunitId = null;
      selectedAdmin1Id = null;
      selectedStrategicRegionId = null;
      selectedLandHex = null;
      updateAdminControls();
      if (!hex) return;
      oceanGridVisible = true;
      if (seaRouteMode) {
        appendRouteHex(hex, lat, lon);
        setRegion("Ocean route waypoint", "SEA ROUTE · " + (seaRouteCells.length) + " WAYPOINTS", hex.id, lat, lon);
      } else {
        selectedOceanCell = hex;
        refreshSelectionTexture();
        setRegion("Ocean hex sector", "OCEAN · HEX GRID CELL", hex.id, lat, lon);
      }
    }
  }

  async function loadGeography() {
    statusEl.textContent = "LOADING GEOGRAPHY";
    const source = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";
    const response = await fetch(source);
    if (!response.ok) throw new Error("Geographic data request failed: " + response.status);
    const data = await response.json();
    countryFeatures = data.features || [];
    landPolygonRegistry.rebuild(countryFeatures, ukSubunitFeatures);
    const landCellBuild = landCellRegistry.build(countryFeatures);
    console.info("DELTA WAR land cells:", landCellBuild.cellCount, "cells across", landCellBuild.countryCount, "country components");
    rebuildLandBoundaries();
    earthMaterial.map = makeEarthTexture(countryFeatures, selectedCountryId, selectedOceanCell, ukSubunitFeatures, selectedUkSubunitId, oceanGridVisible, seaRouteCells, selectedLandPolygonId, selectedAdmin1Id, selectedLandHex);
    earthMaterial.needsUpdate = true;
    statusEl.textContent = "GLOBE ONLINE · " + countryFeatures.length + " COUNTRIES";
    loadUKSubunits().catch(function (error) {
      console.warn("UK constituent-country layer unavailable:", error);
    });
  }

  async function loadUKSubunits() {
    // This local GeoJSON is bundled with the project and uses the same
    // Natural Earth 1:110m scale as the base country map.
    const response = await fetch("data/uk_constituent_regions.geojson");
    if (!response.ok) throw new Error("Local UK region data request failed: " + response.status);
    const data = await response.json();
    const expected = ["UK-ENG", "UK-SCT", "UK-WLS", "UK-NIR"];
    const features = (data.features || []);
    const found = {};
    features.forEach(function (feature) {
      const props = feature.properties || {};
      const id = props.id || feature.id;
      if (id) found[id] = feature;
    });
    const missing = expected.filter(function (id) { return !found[id]; });
    if (missing.length || features.length !== 4) {
      throw new Error("UK region GeoJSON is incomplete; missing: " + missing.join(", "));
    }

    // Fixed order makes the visual layer and click resolution deterministic.
    ukSubunitFeatures = expected.map(function (id) { return found[id]; });
    landPolygonRegistry.rebuild(countryFeatures, ukSubunitFeatures);
    const cellFeatures = countryFeatures.filter(function (feature) {
      const props = feature.properties || {};
      return (props.ISO_A3 || props.ADM0_A3) !== "GBR";
    }).concat(ukSubunitFeatures);
    landCellRegistry.build(cellFeatures);
    rebuildLandBoundaries();
    refreshSelectionTexture();
    statusEl.textContent = "GLOBE ONLINE · " + countryFeatures.length + " COUNTRIES · 4 UK REGIONS READY";
  }

  // Public hooks for future ship selection and maritime route-planning UI.
  window.DeltaWar = window.DeltaWar || {};
  window.DeltaWar.getSurfaceCell = function (latitude, longitude) {
    if (!countryFeatures.length) return null;
    const surface = getSurfaceCell(latitude, longitude);
    if (surface.type === "land") {
      const polygon = landPolygonRegistry.findAt(normalizeLongitude(longitude), latitude);
      if (polygon) surface.polygonId = polygon.id;
    }
    return surface;
  };
  window.DeltaWar.getLandPolygons = function () { return landPolygonRegistry.list(); };
  window.DeltaWar.getLandPolygonCount = function () { return landPolygonRegistry.count(); };
  window.DeltaWar.getAdmin1Regions = function () {
    return window.DeltaWarAdminBoundaries ? window.DeltaWarAdminBoundaries.listFeatures().map(function (feature) {
      const meta = feature.__deltaAdmin || {};
      return { id: meta.id, name: meta.name, country: meta.country, strategicRegionId: meta.strategicRegionId, strategicRegionName: meta.strategicRegionName };
    }) : [];
  };
  window.DeltaWar.getSelectedAdmin1 = function () { return selectedAdmin1Id; };
  window.DeltaWar.getSelectedLandHex = function () {
    return selectedLandHex ? {
      id: selectedLandHex.id,
      centerLatitude: selectedLandHex.centerLatitude,
      centerLongitude: selectedLandHex.centerLongitude,
      ownerId: selectedLandHex.ownerId,
      ownerName: selectedLandHex.ownerName,
      admin1Id: selectedAdmin1Id,
      strategicRegionId: selectedStrategicRegionId,
      countryId: selectedLandHex.ownerId || selectedCountryId || selectedUkSubunitId || null
    } : null;
  };
  window.DeltaWar.getLandHexAt = function (latitude, longitude) {
    if (!findLandFeature(longitude, latitude) && !findUKSubunit(normalizeLongitude(longitude), latitude)) return null;
    const ukRegion = findUKSubunit(normalizeLongitude(longitude), latitude);
    const owner = findLandFeature(longitude, latitude);
    const ownerId = ukRegion ? ((ukRegion.properties || {}).id || ukRegion.id || "GBR") :
      (owner ? (owner.properties.ISO_A3 || owner.properties.ADM0_A3 || "LAND") : "GBR");
    const hex = landCellRegistry.findAt(longitude, latitude, ownerId);
    if (!hex) return null;
    const admin = window.DeltaWarAdminBoundaries
      ? window.DeltaWarAdminBoundaries.findAt(normalizeLongitude(longitude), latitude) : null;
    return {
      id: hex.id,
      centerLatitude: hex.centerLatitude,
      centerLongitude: hex.centerLongitude,
      ownerId: hex.ownerId,
      ownerName: hex.ownerName,
      admin1Id: admin ? admin.id : null,
      admin1Name: admin ? admin.name : null,
      strategicRegionId: admin ? admin.strategicRegionId : null,
      strategicRegionName: admin ? admin.strategicRegionName : null
    };
  };
  window.DeltaWar.isNavigableWater = function (latitude, longitude) {
    return countryFeatures.length > 0 && isWaterCoordinate(latitude, longitude);
  };
  const shipMarkers = [];
  function geoToGlobeVector(latitude, longitude, depth) {
    return new THREE.Vector3(longitude / 180, latitude / 90, depth || 0.008);
  }

  window.DeltaWar = window.DeltaWar || {};
  function orientShipOnGlobe(ship, position, nextPoint, previousPoint) {
    const current = geoToGlobeVector(position.latitude, position.longitude, 0.012);
    ship.position.copy(current);
    let dx = 0, dy = 1;
    const target = nextPoint || previousPoint;
    if (target) {
      dx = (target.longitude - position.longitude) / 180;
      if (dx > 1) dx -= 2;
      if (dx < -1) dx += 2;
      dy = (target.latitude - position.latitude) / 90;
      if (!nextPoint) { dx = -dx; dy = -dy; }
    }
    const heading = Math.atan2(dx, -dy);
    // Lay the ship model flat on the map; its local +Z axis remains the bow.
    ship.rotation.set(Math.PI / 2, 0, heading);
  }

  window.DeltaWar.addShipMarker = function (vesselId, latitude, longitude, headingDegrees) {
    if (!window.DeltaWarShipModel || !window.DeltaWarMaritime) return null;
    const vessel = window.DeltaWarMaritime.getVessel(vesselId);
    if (!vessel) return null;
    const ship = window.DeltaWarShipModel.create(THREE);
    const position = vessel.position || { latitude: latitude, longitude: longitude };
    orientShipOnGlobe(ship, position, vessel.path && vessel.path[1]);
    ship.scale.setScalar(0.045);
    ship.userData.vesselId = vesselId;
    ship.userData.isDeltaWarShip = true;
    globe.add(ship);
    shipMarkers.push(ship);
    return ship;
  };

  function updateShipMarkers(deltaSeconds) {
    if (!window.DeltaWarMaritime) return;
    window.DeltaWarMaritime.update(deltaSeconds);
    shipMarkers.forEach(function (ship) {
      const vessel = window.DeltaWarMaritime.getVessel(ship.userData.vesselId);
      if (!vessel || !vessel.position) return;
      const path = vessel.path || [];
      let nextPoint = null;
      let previousPoint = null;
      if (path.length > 1) {
        if (vessel.progress >= 0.999999) {
          previousPoint = path[path.length - 2];
        } else {
          const segment = Math.min(path.length - 2, Math.floor(vessel.progress * (path.length - 1)));
          previousPoint = path[segment];
          nextPoint = path[segment + 1];
        }
      }
      orientShipOnGlobe(ship, vessel.position, nextPoint, previousPoint);
    });
  }

  function findShipAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(shipMarkers, true);
    return hits.length ? hits[0].object : null;
  }

  function removeVesselRouteLine() {
    if (!vesselRouteLine) return;
    globe.remove(vesselRouteLine);
    if (vesselRouteLine.userData.endpointMarkers) {
      vesselRouteLine.userData.endpointMarkers.forEach(function (marker) {
        globe.remove(marker);
        marker.geometry.dispose();
        marker.material.dispose();
      });
    }
    if (vesselRouteLine.geometry) vesselRouteLine.geometry.dispose();
    if (vesselRouteLine.material) vesselRouteLine.material.dispose();
    vesselRouteLine = null;
  }

  function sphericalInterpolateVector(a, b, t) {
    const start = a.clone().normalize();
    const end = b.clone().normalize();
    const dot = THREE.MathUtils.clamp(start.dot(end), -1, 1);
    const angle = Math.acos(dot);
    if (angle < 0.000001) return start;
    const sinAngle = Math.sin(angle);
    if (Math.abs(sinAngle) < 0.000001) {
      // Nearly antipodal points have no unique short arc; choose a stable perpendicular.
      const axis = new THREE.Vector3(0, 1, 0);
      if (Math.abs(start.dot(axis)) > 0.9) axis.set(1, 0, 0);
      const perpendicular = new THREE.Vector3().crossVectors(start, axis).normalize();
      return start.multiplyScalar(Math.cos(Math.PI * t))
        .add(perpendicular.multiplyScalar(Math.sin(Math.PI * t))).normalize();
    }
    return start.multiplyScalar(Math.sin((1 - t) * angle) / sinAngle)
      .add(end.multiplyScalar(Math.sin(t * angle) / sinAngle)).normalize();
  }

  function buildVesselRouteLine(path) {
    removeVesselRouteLine();
    if (!path || path.length < 2) return;
    const points = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      let deltaLon = b.longitude - a.longitude;
      if (deltaLon > 180) deltaLon -= 360;
      if (deltaLon < -180) deltaLon += 360;
      const steps = Math.max(2, Math.ceil(Math.max(Math.abs(deltaLon), Math.abs(b.latitude - a.latitude)) / 2));
      for (let step = (i === 1 ? 0 : 1); step <= steps; step++) {
        const t = step / steps;
        points.push(new THREE.Vector3(
          (a.longitude + deltaLon * t) / 180,
          (a.latitude + (b.latitude - a.latitude) * t) / 90,
          0.016
        ));
      }
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineDashedMaterial({
      color: 0x68e4d0,
      dashSize: 0.018,
      gapSize: 0.009,
      transparent: true,
      opacity: 1,
      depthWrite: false
    });
    vesselRouteLine = new THREE.Line(geometry, material);
    vesselRouteLine.computeLineDistances();
    vesselRouteLine.renderOrder = 8;
    globe.add(vesselRouteLine);

    // Mark both ends so the route reads clearly as origin -> destination.
    const endpointSpecs = [
      { point: path[0], color: 0x68e4d0 },
      { point: path[path.length - 1], color: 0xffc66d }
    ];
    endpointSpecs.forEach(function (spec) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 8, 6),
        new THREE.MeshBasicMaterial({ color: spec.color, depthWrite: false })
      );
      marker.position.copy(geoToGlobeVector(spec.point.latitude, spec.point.longitude, 0.018));
      marker.renderOrder = 9;
      globe.add(marker);
      vesselRouteLine.userData.endpointMarkers = vesselRouteLine.userData.endpointMarkers || [];
      vesselRouteLine.userData.endpointMarkers.push(marker);
    });
  }

  window.DeltaWar.showVesselInfo = function (vesselId, clientX, clientY) {
    if (!window.DeltaWarMaritime || !ui.vesselPanel) return false;
    const vessel = window.DeltaWarMaritime.getVessel(vesselId);
    if (!vessel) return false;
    ui.vesselName.textContent = vessel.name;
    ui.vesselClass.textContent = vessel.className;
    ui.vesselOrigin.textContent = vessel.origin;
    ui.vesselDestination.textContent = vessel.destination;
    ui.vesselRouteType.textContent = vessel.type === "military" ? "PLAYER-PLANNED HEX ROUTE" : "AUTOMATIC SHIPPING LANE";
    ui.vesselPanel.style.display = "block";
    // Keep the information card away from the vessel's route so it cannot hide
    // the very path the player is trying to inspect.
    ui.vesselPanel.style.left = "18px";
    ui.vesselPanel.style.right = "auto";
    ui.vesselPanel.style.top = "auto";
    ui.vesselPanel.style.bottom = "86px";
    buildVesselRouteLine(vessel.path);
    return true;
  };

  window.DeltaWar.hideVesselInfo = function () {
    if (ui.vesselPanel) ui.vesselPanel.style.display = "none";
    removeVesselRouteLine();
  };

  window.DeltaWar.showOceanGrid = function () {
    oceanGridVisible = true;
    refreshSelectionTexture();
  };
  window.DeltaWar.hideOceanGrid = function () {
    oceanGridVisible = false;
    refreshSelectionTexture();
  };
  window.DeltaWar.startSeaRoute = function () {
    if (!selectedVesselId) {
      updateRouteUI("SELECT A MILITARY SHIP FIRST");
      return false;
    }
    const selectedVessel = window.DeltaWarMaritime.getVessel(selectedVesselId);
    if (!selectedVessel || selectedVessel.type !== "military") {
      updateRouteUI("ONLY MILITARY SHIPS ACCEPT MANUAL ROUTES");
      return false;
    }
    seaRouteCells = [];
    seaRouteMode = true;
    seaRouteConfirmed = false;
    oceanGridVisible = true;
    refreshSelectionTexture();
    updateRouteUI("ROUTE FOR " + selectedVessel.name + " · CLICK WATER");
    return true;
  };
  window.DeltaWar.undoSeaRouteStep = function () {
    if (seaRouteCells.length) seaRouteCells.pop();
    selectedOceanCell = seaRouteCells.length ? seaRouteCells[seaRouteCells.length - 1] : null;
    refreshSelectionTexture();
    updateRouteUI();
  };
  window.DeltaWar.clearSeaRoute = function () {
    seaRouteCells = [];
    seaRouteMode = false;
    seaRouteConfirmed = false;
    selectedOceanCell = null;
    oceanGridVisible = false;
    refreshSelectionTexture();
    updateRouteUI();
  };
  window.DeltaWar.confirmSeaRoute = function () {
    if (seaRouteCells.length < 2) {
      updateRouteUI("ADD AT LEAST TWO CONNECTED WATER POINTS");
      return false;
    }
    if (!selectedVesselId) {
      updateRouteUI("SELECT A MILITARY SHIP FIRST");
      return false;
    }
    const route = window.DeltaWar.getSeaRoute();
    try {
      const updated = window.DeltaWarMaritime.setRoute(selectedVesselId, route);
      if (!updated) {
        updateRouteUI("ROUTE COULD NOT BE ASSIGNED");
        return false;
      }
    } catch (error) {
      updateRouteUI(error.message || "INVALID MARITIME ROUTE");
      return false;
    }
    seaRouteMode = false;
    seaRouteConfirmed = true;
    refreshSelectionTexture();
    updateRouteUI(updated.hasPendingRoute ? "NEW ORDER QUEUED · FINISHING CURRENT ROUTE" : "ROUTE ASSIGNED · " + seaRouteCells.length + " WAYPOINTS");
    return true;
  };
  window.DeltaWar.getSeaRoute = function () {
    return seaRouteCells.map(function (cell) {
      return { id: cell.id, gridId: cell.gridId, latitude: cell.centerLat, longitude: cell.centerLon };
    });
  };
  if (ui.adminLoad) ui.adminLoad.addEventListener("click", loadSelectedAdminBoundaries);
  updateAdminControls();
  if (ui.routeStart) ui.routeStart.addEventListener("click", window.DeltaWar.startSeaRoute);
  if (ui.routeUndo) ui.routeUndo.addEventListener("click", window.DeltaWar.undoSeaRouteStep);
  if (ui.routeClear) ui.routeClear.addEventListener("click", window.DeltaWar.clearSeaRoute);
  if (ui.routeConfirm) ui.routeConfirm.addEventListener("click", window.DeltaWar.confirmSeaRoute);
  updateRouteUI();

  const canvas = renderer.domElement;
  function setMapZoom(nextZoom) {
    zoom = Math.max(1, Math.min(8, nextZoom));
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    applyMapPan();
  }
  function resetMapView() {
    panX = 0; panY = 0;
    setMapZoom(1);
  }
  document.querySelectorAll("[data-map-action]").forEach(function (button) {
    button.addEventListener("click", function () {
      const action = button.getAttribute("data-map-action");
      if (action === "zoom-in") setMapZoom(zoom * 1.2);
      else if (action === "zoom-out") setMapZoom(zoom / 1.2);
      else if (action === "reset") resetMapView();
      else if (action === "start-route" && window.DeltaWar.startSeaRoute) window.DeltaWar.startSeaRoute();
      else if (action === "load-provinces" && ui.adminLoad && !ui.adminLoad.disabled) ui.adminLoad.click();
    });
  });
  document.querySelectorAll(".map-mode-button").forEach(function (button) {
    button.addEventListener("click", function () {
      const wasActive = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", wasActive ? "false" : "true");
    });
  });
  canvas.addEventListener("pointerdown", function (event) {
    dragging = true;
    moved = false;
    pointerDown = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", function (event) {
    if (!dragging && shipMarkers.length) {
      const hit = findShipAt(event.clientX, event.clientY);
      if (hit) {
        let root = hit;
        while (root && !root.userData.isDeltaWarShip) root = root.parent;
        if (root) window.DeltaWar.showVesselInfo(root.userData.vesselId, event.clientX, event.clientY);
      } else {
        window.DeltaWar.hideVesselInfo();
      }
    }
    if (!dragging || !pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) {
      const aspect = view.clientWidth / Math.max(1, view.clientHeight);
      const halfWidth = Math.max(1, aspect / 2);
      const halfHeight = halfWidth / aspect;
      panX -= dx * (2 * halfWidth) / Math.max(1, view.clientWidth) / zoom;
      panY += dy * (2 * halfHeight) / Math.max(1, view.clientHeight) / zoom;
      applyMapPan();
      pointerDown = { x: event.clientX, y: event.clientY };
    }
  });
  canvas.addEventListener("pointerup", function (event) {
    if (!moved && pointerDown) {
      const shipHit = findShipAt(event.clientX, event.clientY);
      if (shipHit) {
        let root = shipHit;
        while (root && !root.userData.isDeltaWarShip) root = root.parent;
        if (root) {
          selectedVesselId = root.userData.vesselId;
          const vessel = window.DeltaWarMaritime.getVessel(selectedVesselId);
          if (vessel) {
            window.DeltaWar.showVesselInfo(selectedVesselId, event.clientX, event.clientY);
            updateRouteUI(vessel.type === "military" ? "SELECTED · " + vessel.name + " · READY FOR ORDERS" : "COMMERCIAL / CIVILIAN SHIPS USE AUTO LANES");
          }
        }
      } else {
        selectAt(event.clientX, event.clientY);
      }
    }
    dragging = false;
    pointerDown = null;
  });
  canvas.addEventListener("pointercancel", function () { dragging = false; pointerDown = null; });
  canvas.addEventListener("wheel", function (event) {
    event.preventDefault();
    zoom = Math.max(0.75, Math.min(8, zoom * (event.deltaY > 0 ? 0.9 : 1.1)));
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    applyMapPan();
  }, { passive: false });

  window.addEventListener("resize", function () {
    const width = Math.max(1, view.clientWidth);
    const height = Math.max(1, view.clientHeight);
    const aspect = width / height;
    const halfWidth = Math.max(1, aspect / 2);
    const halfHeight = halfWidth / aspect;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    applyMapPan();
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  });

  let previousFrameTime = 0;
  function animate(timestamp) {
    requestAnimationFrame(animate);
    const deltaSeconds = previousFrameTime ? Math.min(0.1, (timestamp - previousFrameTime) / 1000) : 0;
    previousFrameTime = timestamp;
    updateShipMarkers(deltaSeconds);
    renderer.render(scene, camera);
  }
  animate(0);

  // Register the preview vessel only after land/water classification is ready.
  loadGeography().then(function () {
    window.DeltaWarMaritime.setWaterValidator(isWaterCoordinate);
    const demoPath = [
      { latitude: 5, longitude: -42 },
      { latitude: 4, longitude: -34 },
      { latitude: 5, longitude: -26 },
      { latitude: 7, longitude: -19 }
    ];
    window.DeltaWarMaritime.registerLane("DEMO-COASTAL-LANE", {
      name: "Demonstration lane",
      path: demoPath,
      loop: false
    });
    window.DeltaWarMaritime.registerVessel({
      id: "DEMO-FRIGATE-01",
      name: "DELTA Frigate 01",
      type: "military",
      className: "Light frigate",
      origin: "Demo Port A",
      destination: "Demo Port B",
      speed: 0.004,
      hexRoute: demoPath
    });
    window.DeltaWar.addShipMarker("DEMO-FRIGATE-01", demoPath[0].latitude, demoPath[0].longitude, 90);
  }).catch(function (error) {
    console.error("Maritime preview initialization failed:", error);
    if (ui.routeStatus) ui.routeStatus.textContent = "MARITIME DATA ERROR";
  });
})();