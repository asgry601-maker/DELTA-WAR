(function (root) {
  "use strict";

  function ringsOfPolygon(geometry) {
    if (!geometry) return [];
    if (geometry.type === "Polygon") return [geometry.coordinates || []];
    if (geometry.type === "MultiPolygon") return geometry.coordinates || [];
    return [];
  }

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (((a[1] > lat) !== (b[1] > lat)) &&
          lon < ((b[0] - a[0]) * (lat - a[1])) / ((b[1] - a[1]) || 1e-10) + a[0]) {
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

  function create() {
    let polygons = [];
    function addFeatures(features, layer) {
      (features || []).forEach(function (feature) {
        const props = feature.properties || {};
        const ownerId = layer === "uk"
          ? (props.id || feature.id || "UK-REGION")
          : (props.ISO_A3 || props.ADM0_A3 || "LAND");
        const ownerName = layer === "uk"
          ? (props.display_name || props.name || ownerId)
          : (props.ADMIN || props.NAME || props.name || ownerId);
        ringsOfPolygon(feature.geometry).forEach(function (rings, index) {
          if (!rings.length || !rings[0] || rings[0].length < 4) return;
          polygons.push({
            id: "LANDPOLY-" + ownerId + "-" + String(index + 1).padStart(3, "0"),
            ownerId: ownerId,
            ownerName: ownerName,
            layer: layer,
            polygonIndex: index + 1,
            rings: rings,
            feature: feature
          });
        });
      });
    }
    return {
      rebuild: function (countries, ukRegions) {
        polygons = [];
        addFeatures(countries, "country");
        addFeatures(ukRegions, "uk");
        return polygons.length;
      },
      findAt: function (longitude, latitude) {
        for (let i = polygons.length - 1; i >= 0; i--) {
          if (pointInPolygon(longitude, latitude, polygons[i].rings)) return polygons[i];
        }
        return null;
      },
      getById: function (id) {
        for (let i = 0; i < polygons.length; i++) if (polygons[i].id === id) return polygons[i];
        return null;
      },
      list: function () {
        return polygons.map(function (p) {
          return { id: p.id, ownerId: p.ownerId, ownerName: p.ownerName, layer: p.layer, polygonIndex: p.polygonIndex };
        });
      },
      count: function () { return polygons.length; }
    };
  }

  root.DeltaWarLandPolygons = { create: create };
})(window);
