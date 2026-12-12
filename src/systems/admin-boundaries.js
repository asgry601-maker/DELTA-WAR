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

  function featureArea(feature) {
    var total = 0;
    ringsOf(feature.geometry).forEach(function (rings) {
      rings.forEach(function (ring, index) {
        var area = 0;
        for (var i = 0; i < ring.length - 1; i++) {
          var a = ring[i], b = ring[i + 1];
          area += (b[0] - a[0]) * Math.sin((a[1] + b[1]) * Math.PI / 360);
        }
        total += (index === 0 ? 1 : -1) * Math.abs(area) * 6371 * 6371 / 2;
      });
    });
    return Math.max(0, total);
  }

  function buildStrategicRegions(features, countryCode) {
    var count = features.length;
    var areas = features.map(featureArea);
    var sorted = areas.slice().sort(function (a, b) { return a - b; });
    var median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    var threshold = median * 0.28;
    var parents = features.map(function (_, index) { return index; });
    var adjacency = features.map(function () { return Object.create(null); });
    var edgeOwners = Object.create(null);

    function find(index) {
      while (parents[index] !== index) {
        parents[index] = parents[parents[index]];
        index = parents[index];
      }
      return index;
    }
    function unite(a, b) {
      var ra = find(a), rb = find(b);
      if (ra !== rb) parents[rb] = ra;
    }
    function pointKey(point) {
      return Number(point[0]).toFixed(4) + "," + Number(point[1]).toFixed(4);
    }

    features.forEach(function (feature, featureIndex) {
      ringsOf(feature.geometry).forEach(function (polygon) {
        polygon.forEach(function (ring) {
          for (var i = 1; i < ring.length; i++) {
            var a = pointKey(ring[i - 1]), b = pointKey(ring[i]);
            var edge = a < b ? a + "|" + b : b + "|" + a;
            if (edgeOwners[edge] !== undefined && edgeOwners[edge] !== featureIndex) {
              var other = edgeOwners[edge];
              adjacency[featureIndex][other] = true;
              adjacency[other][featureIndex] = true;
            } else {
              edgeOwners[edge] = featureIndex;
            }
          }
        });
      });
    });

    var small = [];
    for (var i = 0; i < count; i++) if (median > 0 && areas[i] < threshold) small.push(i);
    small.sort(function (a, b) { return areas[a] - areas[b]; });
    small.forEach(function (index) {
      var neighbors = Object.keys(adjacency[index]).map(Number);
      if (!neighbors.length) return;
      neighbors.sort(function (a, b) { return areas[b] - areas[a]; });
      // Merge only into a geographically adjacent province, preferring the largest neighbor.
      unite(index, neighbors[0]);
    });

    var groups = Object.create(null);
    features.forEach(function (feature, index) {
      var rootIndex = find(index);
      if (!groups[rootIndex]) groups[rootIndex] = [];
      groups[rootIndex].push(index);
    });

    var regionIndex = 0;
    Object.keys(groups).forEach(function (rootIndex) {
      var members = groups[rootIndex];
      members.sort(function (a, b) { return a - b; });
      regionIndex++;
      var regionId = "STRAT-" + countryCode + "-" + String(regionIndex).padStart(3, "0");
      var regionName = members.length > 1 ? "Merged strategic region " + String(regionIndex).padStart(2, "0")
        : features[members[0]].__deltaAdmin.name;
      members.forEach(function (memberIndex) {
        var meta = features[memberIndex].__deltaAdmin;
        meta.strategicRegionId = regionId;
        meta.strategicRegionName = regionName;
        meta.mergedProvinceIds = members.map(function (member) {
          return features[member].__deltaAdmin.id;
        });
      });
    });
    return {
      count: Object.keys(groups).length,
      mergedProvinceCount: count - Object.keys(groups).length,
      smallProvinceThresholdKm2: threshold
    };
  }

  async function loadCountry(iso3) {
    const code = String(iso3 || "").toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || code === "-99") {
      throw new Error("This country has no usable ISO-3 code for its province dataset.");
    }
    if (countryCache[code]) {
      activeCountry = code;
      activeFeatures = countryCache[code];
      const cachedRegionCount = listStrategicRegions().length;
      return { country: code, count: activeFeatures.length, cached: true,
        strategicRegions: { count: cachedRegionCount, mergedProvinceCount: activeFeatures.length - cachedRegionCount } };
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
    const strategicSummary = buildStrategicRegions(features, code);
    countryCache[code] = features;
    activeCountry = code;
    activeFeatures = features;
    return { country: code, count: features.length, cached: false, strategicRegions: strategicSummary, metadata: {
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
          return { feature: feature, id: feature.__deltaAdmin.id, name: feature.__deltaAdmin.name, country: activeCountry,
            strategicRegionId: feature.__deltaAdmin.strategicRegionId || null,
            strategicRegionName: feature.__deltaAdmin.strategicRegionName || feature.__deltaAdmin.name,
            mergedProvinceIds: feature.__deltaAdmin.mergedProvinceIds || [feature.__deltaAdmin.id] };
        }
      }
    }
    return null;
  }

  function listFeatures() { return activeFeatures.slice(); }
  function listStrategicRegions() {
    var regions = Object.create(null);
    activeFeatures.forEach(function (feature) {
      var meta = feature.__deltaAdmin || {};
      if (!meta.strategicRegionId) return;
      if (!regions[meta.strategicRegionId]) regions[meta.strategicRegionId] = {
        id: meta.strategicRegionId, name: meta.strategicRegionName,
        provinceIds: meta.mergedProvinceIds || [meta.id]
      };
    });
    return Object.keys(regions).map(function (id) { return regions[id]; });
  }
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
    listStrategicRegions: listStrategicRegions,
    getFeature: getFeature,
    getActiveCountry: function () { return activeCountry; },
    getCount: function () { return activeFeatures.length; }
  };
})(window);
