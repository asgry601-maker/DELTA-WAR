(function (root) {
  "use strict";

  const API_ROOT = "https://www.geoboundaries.org/api/current/gbOpen/";
  const countryCache = Object.create(null);
  let activeCountry = null;
  let activeFeatures = [];

  function ringsOf(geometry) {
    if (!geometry) return [];
    if (geometry.type === "Polygon") return [geometry.coordinates || []];
    if (geometry.type === "MultiPolygon") return geometry.coordinates || [];
    return [];
  }

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (!a || !b) continue;
      let ax = a[0], bx = b[0];
      // Shift a ring around the queried longitude to handle the date line.
      while (ax - lon > 180) ax -= 360;
      while (ax - lon < -180) ax += 360;
      while (bx - lon > 180) bx -= 360;
      while (bx - lon < -180) bx += 360;
      if (((a[1] > lat) !== (b[1] > lat)) &&
          lon < ((bx - ax) * (lat - a[1])) / ((b[1] - a[1]) || 1e-10) + ax) {
        inside = !inside;
      }
    }
    return inside;
  }

  function pointInPolygon(lon, lat, rings) {
    if (!rings.length || !pointInRing(lon, lat, rings[0])) return false;
    for (let i = 1; i < rings.length; i++) {
      if (pointInRing(lon, lat, rings[i])) return false;
    }
    return true;
  }

  function featureName(feature, index) {
    const p = feature.properties || {};
    return p.shapeName || p.name || p.NAME_1 || p.NAME || p.admin1Name || p.name_en || ("Administrative region " + (index + 1));
  }

  function featureCode(feature) {
    const p = feature.properties || {};
    return p.shapeISO || p.iso_3166_2 || p.HASC_1 || p.code || p.shapeID || "";
  }

  async function loadCountry(iso3) {
    const code = String(iso3 || "").toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || code === "-99") {
      throw new Error("This country has no usable ISO-3 code for its province dataset.");
    }
    if (countryCache[code]) {
      activeCountry = code;
      activeFeatures = countryCache[code];
      return { country: code, count: activeFeatures.length, cached: true };
    }

    const metaResponse = await fetch(API_ROOT + encodeURIComponent(code) + "/ADM1/");
    if (!metaResponse.ok) {
      if (metaResponse.status === 404) throw new Error("No open ADM1 boundary dataset is available for " + code + ".");
      throw new Error("Administrative boundary metadata request failed (" + metaResponse.status + ").");
    }
    const metadata = await metaResponse.json();
    const geometryUrl = metadata.simplifiedGeometryGeoJSON || metadata.gjDownloadURL;
    if (!geometryUrl) throw new Error("The boundary service did not provide a GeoJSON download link.");

    const geoResponse = await fetch(geometryUrl);
    if (!geoResponse.ok) throw new Error("Province geometry download failed (" + geoResponse.status + ").");
    const geojson = await geoResponse.json();
    const features = (geojson.features || []).filter(function (feature) {
      return feature && feature.geometry && (feature.geometry.type === "Polygon" || feature.geometry.type === "MultiPolygon");
    });
    if (!features.length) throw new Error("The ADM1 dataset contains no usable polygon features.");

    features.forEach(function (feature, index) {
      const p = feature.properties || {};
      feature.__deltaAdmin = {
        id: "ADM1-" + code + "-" + (featureCode(feature) || String(index + 1).padStart(3, "0")),
        country: code,
        name: featureName(feature, index),
        index: index
      };
    });
    countryCache[code] = features;
    activeCountry = code;
    activeFeatures = features;
    return { country: code, count: features.length, cached: false, metadata: {
      boundaryYearRepresented: metadata.boundaryYearRepresented || metadata.boundaryYear || "unknown",
      boundarySource: metadata.boundarySource || "geoBoundaries",
      boundaryLicense: metadata.boundaryLicense || "See geoBoundaries metadata"
    }};
  }

  function setActiveCountry(iso3) {
    const code = String(iso3 || "").toUpperCase();
    activeCountry = code;
    activeFeatures = countryCache[code] || [];
    return activeFeatures.length;
  }

  function findAt(longitude, latitude) {
    for (let i = activeFeatures.length - 1; i >= 0; i--) {
      const feature = activeFeatures[i];
      const polygons = ringsOf(feature.geometry);
      for (let p = 0; p < polygons.length; p++) {
        if (pointInPolygon(longitude, latitude, polygons[p])) {
          return { feature: feature, id: feature.__deltaAdmin.id, name: feature.__deltaAdmin.name, country: activeCountry };
        }
      }
    }
    return null;
  }

  function listFeatures() { return activeFeatures.slice(); }
  function getFeature(id) {
    for (let i = 0; i < activeFeatures.length; i++) {
      if (activeFeatures[i].__deltaAdmin.id === id) return activeFeatures[i];
    }
    return null;
  }

  root.DeltaWarAdminBoundaries = {
    loadCountry: loadCountry,
    setActiveCountry: setActiveCountry,
    findAt: findAt,
    listFeatures: listFeatures,
    getFeature: getFeature,
    getActiveCountry: function () { return activeCountry; },
    getCount: function () { return activeFeatures.length; }
  };
})(window);
