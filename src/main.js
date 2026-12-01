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
    lon: document.getElementById("region-lon")
  };

  if (!window.THREE) {
    showError("Three.js could not load. Check the internet connection and reload.");
    return;
  }

  const THREE = window.THREE;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, view.clientWidth / view.clientHeight, 0.1, 100);
  camera.position.set(0, 0, 3.35);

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

  const earthMaterial = new THREE.MeshLambertMaterial({
    color: 0xffffff
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), earthMaterial);
  earth.name = "earth";
  globe.add(earth);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.025, 64, 48),
    new THREE.MeshBasicMaterial({ color: 0x287fc4, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false })
  );
  globe.add(atmosphere);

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
  let selectedCountryId = null;
  let selectedUkSubunitId = null;
  let selectedOceanCell = null;
  let dragging = false;
  let pointerDown = null;
  let moved = false;
  let targetRotationX = -0.12;
  let targetRotationY = -0.35;
  let zoom = 3.35;

  globe.rotation.x = targetRotationX;
  globe.rotation.y = targetRotationY;

  function showError(message) {
    errorEl.textContent = message;
    errorEl.style.display = "block";
    statusEl.textContent = "INITIALIZATION ERROR";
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

  function makeEarthTexture(features, selectedCountry, selectedOcean, ukFeatures, selectedUkSubunit) {
    const width = 2048;
    const height = 1024;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const ocean = ctx.createLinearGradient(0, 0, 0, height);
    ocean.addColorStop(0, "#082b4a");
    ocean.addColorStop(0.5, "#06365b");
    ocean.addColorStop(1, "#041d39");
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, width, height);

    // Subtle ocean texture, kept intentionally inexpensive for older GPUs.
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      ctx.fillStyle = i % 3 ? "rgba(91,151,184,0.035)" : "rgba(0,9,25,0.06)";
      ctx.fillRect(x, y, 1 + Math.random() * 5, 1 + Math.random() * 2);
    }

    features.forEach(function (feature) {
      const name = feature.properties.ADMIN || feature.properties.NAME || feature.properties.name || "Unknown";
      const rings = ringsOf(feature.geometry);
      const iso = feature.properties.ISO_A3 || feature.properties.ADM0_A3 || "LAND";
      ctx.fillStyle = selectedCountry === iso ? "#d9ad54" : stableColor(name);
      ctx.strokeStyle = "rgba(12,25,30,0.88)";
      ctx.lineWidth = 2.2;
      rings.forEach(function (ring) {
        ctx.beginPath();
        drawRing(ctx, ring, width, height);
        ctx.fill();
        ctx.stroke();
      });
    });

    // Draw the four constituent countries of the UK over the sovereign UK polygon.
    // These are texture-painted on the same sphere surface (no mesh extrusion).
    (ukFeatures || []).forEach(function (feature) {
      const props = feature.properties || {};
      const name = ukConstituentName(props) || "UK region";
      const regionId = props.GU_A3 || props.ADM0_A3 || props.SU_A3 || name;
      ctx.fillStyle = selectedUkSubunit === regionId ? "#e4bd67" : stableColor(name);
      ctx.strokeStyle = "rgba(10,22,30,0.98)";
      ctx.lineWidth = 3.2;
      ringsOf(feature.geometry).forEach(function (ring) {
        ctx.beginPath();
        drawRing(ctx, ring, width, height);
        ctx.fill();
        ctx.stroke();
      });
    });

    if (selectedOcean) {
      const x0 = mapX(selectedOcean.lon, width);
      const x1 = mapX(selectedOcean.lon + 10, width);
      const y0 = mapY(selectedOcean.lat + 10, height);
      const y1 = mapY(selectedOcean.lat, height);
      ctx.fillStyle = "rgba(255,190,75,0.28)";
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.strokeStyle = "#ffd36b";
      ctx.lineWidth = 3;
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }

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
    earthMaterial.map = makeEarthTexture(countryFeatures, selectedCountryId, selectedOceanCell, ukSubunitFeatures, selectedUkSubunitId);
    earthMaterial.needsUpdate = true;
    if (oldMap) oldMap.dispose();
  }

  function selectAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(earth, false);
    if (!hits.length) return;

    const localPoint = globe.worldToLocal(hits[0].point.clone());
    const coords = vectorToLatLon(localPoint);
    const lon = ((coords.lon + 180 + 360) % 360) - 180;
    const lat = coords.lat;
    const ukSubunit = findUKSubunit(lon, lat);
    const country = ukSubunit ? null : findCountry(lon, lat);

    if (ukSubunit) {
      const props = ukSubunit.properties || {};
      const name = ukConstituentName(props) || "UK constituent country";
      const id = props.GU_A3 || props.ADM0_A3 || props.SU_A3 || name;
      selectedCountryId = null;
      selectedUkSubunitId = id;
      selectedOceanCell = null;
      refreshSelectionTexture();
      setRegion(name, "UNITED KINGDOM · CONSTITUENT COUNTRY", "GBR-" + id, lat, lon);
    } else if (country) {
      selectedCountryId = country.properties.ISO_A3 || country.properties.ADM0_A3 || "LAND";
      selectedUkSubunitId = null;
      selectedOceanCell = null;
      refreshSelectionTexture();
      const name = country.properties.ADMIN || country.properties.NAME || country.properties.name || "Land region";
      const iso = country.properties.ISO_A3 || country.properties.ADM0_A3 || "LAND";
      setRegion(name, "LAND · COUNTRY AREA", "LAND-" + iso, lat, lon);
    } else {
      const cellLat = Math.floor((lat + 90) / 10) * 10 - 90;
      const cellLon = Math.floor((lon + 180) / 10) * 10 - 180;
      selectedCountryId = null;
      selectedUkSubunitId = null;
      selectedOceanCell = { lat: cellLat, lon: cellLon };
      refreshSelectionTexture();
      const id = "OCEAN-" + (cellLat + 90) + "-" + (cellLon + 180);
      setRegion("Ocean sector", "OCEAN · 10° GRID CELL", id, lat, lon);
    }
  }

  async function loadGeography() {
    statusEl.textContent = "LOADING GEOGRAPHY";
    const source = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";
    const response = await fetch(source);
    if (!response.ok) throw new Error("Geographic data request failed: " + response.status);
    const data = await response.json();
    countryFeatures = data.features || [];
    earthMaterial.map = makeEarthTexture(countryFeatures, selectedCountryId, selectedOceanCell, ukSubunitFeatures, selectedUkSubunitId);
    earthMaterial.needsUpdate = true;
    statusEl.textContent = "GLOBE ONLINE · " + countryFeatures.length + " COUNTRIES";
    loadUKSubunits().catch(function (error) {
      console.warn("UK constituent-country layer unavailable:", error);
    });
  }

  function ukConstituentName(props) {
    const fields = ["GEOUNIT", "NAME", "NAME_EN", "ADMIN", "FORMAL_EN", "BRK_NAME", "SUBUNIT"];
    const wanted = ["England", "Scotland", "Wales", "Northern Ireland"];
    for (let i = 0; i < fields.length; i++) {
      const value = String(props[fields[i]] || "").trim();
      if (wanted.indexOf(value) !== -1) return value;
    }
    return null;
  }

  async function loadUKSubunits() {
    // Use Natural Earth's MAP UNITS layer, not MAP SUBUNITS.
    // Map units explicitly represent England, Scotland, Wales and Northern Ireland.
    const sources = [
      "https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_50m_admin_0_map_units.geojson",
      "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_50m_admin_0_map_units.geojson",
      "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_map_units.geojson"
    ];
    let data = null;
    let lastError = null;
    for (let i = 0; i < sources.length; i++) {
      try {
        const response = await fetch(sources[i]);
        if (!response.ok) throw new Error("UK map-unit data request failed: " + response.status);
        data = await response.json();
        if (data && Array.isArray(data.features)) break;
        throw new Error("UK map-unit data has no feature collection");
      } catch (error) {
        lastError = error;
        data = null;
      }
    }
    if (!data) throw lastError || new Error("UK map-unit data unavailable");

    ukSubunitFeatures = data.features.filter(function (feature) {
      const props = feature.properties || {};
      const name = ukConstituentName(props);
      if (!name) return false;
      const sovereign = String(props.SOVEREIGNT || props.SOVEREIGN || "").trim();
      const adm0 = String(props.ADM0_A3 || props.SOV_A3 || "").trim();
      return sovereign === "United Kingdom" || adm0 === "GBR" ||
        // Older Natural Earth map-unit exports may omit sovereignty fields.
        (!!name && (props.GU_A3 === "GBR" || props.SU_A3 === "GBR"));
    });

    const found = {};
    ukSubunitFeatures.forEach(function (feature) {
      const name = ukConstituentName(feature.properties || {});
      if (name) found[name] = true;
    });
    const expected = ["England", "Scotland", "Wales", "Northern Ireland"];
    const missing = expected.filter(function (name) { return !found[name]; });
    if (missing.length) {
      console.error("UK constituent map units missing:", missing.join(", "));
      throw new Error("Incomplete UK map-unit layer: " + missing.join(", "));
    }

    refreshSelectionTexture();
    statusEl.textContent = "GLOBE ONLINE · " + countryFeatures.length + " COUNTRIES · 4 UK COUNTRIES READY";
  }

  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", function (event) {
    dragging = true;
    moved = false;
    pointerDown = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", function (event) {
    if (!dragging || !pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) {
      targetRotationY += dx * 0.005;
      targetRotationX += dy * 0.005;
      targetRotationX = Math.max(-1.45, Math.min(1.45, targetRotationX));
      pointerDown = { x: event.clientX, y: event.clientY };
    }
  });
  canvas.addEventListener("pointerup", function (event) {
    if (!moved && pointerDown) selectAt(event.clientX, event.clientY);
    dragging = false;
    pointerDown = null;
  });
  canvas.addEventListener("pointercancel", function () { dragging = false; pointerDown = null; });
  canvas.addEventListener("wheel", function (event) {
    event.preventDefault();
    zoom = Math.max(1.65, Math.min(5.5, zoom + event.deltaY * 0.002));
    camera.position.z = zoom;
  }, { passive: false });

  window.addEventListener("resize", function () {
    const width = Math.max(1, view.clientWidth);
    const height = Math.max(1, view.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  });

  function animate() {
    requestAnimationFrame(animate);
    globe.rotation.x += (targetRotationX - globe.rotation.x) * 0.12;
    globe.rotation.y += (targetRotationY - globe.rotation.y) * 0.12;
    renderer.render(scene, camera);
  }
  animate();

  loadGeography().catch(function (error) {
    console.error(error);
    showError("Could not load country boundaries. Check internet access, then reload.");
  });
})();