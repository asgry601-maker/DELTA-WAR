(function (root) {
  "use strict";

  function normalizeLon(value) {
    return ((value + 180) % 360 + 360) % 360 - 180;
  }

  function hashText(value) {
    var hash = 2166136261;
    for (var i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function random01(seed) {
    var value = seed >>> 0;
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  }

  function polygonsOf(geometry) {
    if (!geometry) return [];
    if (geometry.type === "Polygon") return [geometry.coordinates || []];
    if (geometry.type === "MultiPolygon") return geometry.coordinates || [];
    return [];
  }

  function pointInRing(lon, lat, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var a = ring[i], b = ring[j];
      if (((a[1] > lat) !== (b[1] > lat)) &&
          lon < (b[0] - a[0]) * (lat - a[1]) / ((b[1] - a[1]) || 1e-9) + a[0]) {
        inside = !inside;
      }
    }
    return inside;
  }

  function pointInPolygon(lon, lat, rings) {
    if (!rings || !rings.length || !pointInRing(lon, lat, rings[0])) return false;
    for (var i = 1; i < rings.length; i++) {
      if (pointInRing(lon, lat, rings[i])) return false;
    }
    return true;
  }

  function boundsOf(ring) {
    var minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (var i = 0; i < ring.length; i++) {
      minLon = Math.min(minLon, ring[i][0]);
      maxLon = Math.max(maxLon, ring[i][0]);
      minLat = Math.min(minLat, ring[i][1]);
      maxLat = Math.max(maxLat, ring[i][1]);
    }
    return { minLon: minLon, maxLon: maxLon, minLat: minLat, maxLat: maxLat };
  }

  function clipHalfPlane(poly, nx, ny, limit) {
    var output = [];
    if (!poly.length) return output;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var da = nx * a.x + ny * a.y - limit;
      var db = nx * b.x + ny * b.y - limit;
      var insideA = da <= 1e-8, insideB = db <= 1e-8;
      if (insideA) output.push(a);
      if (insideA !== insideB) {
        var t = da / (da - db);
        output.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    return output;
  }

  function buildCellPolygon(seed, seeds, step, cosLat) {
    var poly = [
      { x: seed.x - step * 1.65, y: seed.y - step * 1.65 },
      { x: seed.x + step * 1.65, y: seed.y - step * 1.65 },
      { x: seed.x + step * 1.65, y: seed.y + step * 1.65 },
      { x: seed.x - step * 1.65, y: seed.y + step * 1.65 }
    ];
    for (var i = 0; i < seeds.length && poly.length; i++) {
      var other = seeds[i];
      if (other === seed) continue;
      var dx = other.x - seed.x, dy = other.y - seed.y;
      if (dx * dx + dy * dy > step * step * 10.5) continue;
      poly = clipHalfPlane(poly, 2 * dx, 2 * dy,
        other.x * other.x + other.y * other.y - seed.x * seed.x - seed.y * seed.y);
    }
    return poly.map(function (point) {
      return [normalizeLon(point.x / cosLat), point.y];
    });
  }

  function create() {
    var countries = [];
    var cells = [];
    var cellById = Object.create(null);
    var countryById = Object.create(null);
    var spacing = 4.7;

    function build(features) {
      countries = [];
      cells = [];
      cellById = Object.create(null);
      countryById = Object.create(null);

      (features || []).forEach(function (feature, featureIndex) {
        var props = feature.properties || {};
        var ownerId = props.ISO_A3 || props.ADM0_A3 || props.ADM0_A3_US || props.id || feature.id || ("COUNTRY-" + featureIndex);
        var ownerName = props.ADMIN || props.NAME || props.name || props.display_name || ownerId;
        polygonsOf(feature.geometry).forEach(function (rings, polygonIndex) {
          if (!rings || !rings.length || rings[0].length < 4) return;
          var bounds = boundsOf(rings[0]);
          var midLat = (bounds.minLat + bounds.maxLat) / 2;
          var cosLat = Math.max(0.22, Math.cos(midLat * Math.PI / 180));
          var step = spacing;
          var lonStep = step / cosLat;
          var phase = hashText(ownerId + ":" + polygonIndex);
          var offsetLon = (random01(phase) - 0.5) * lonStep;
          var offsetLat = (random01(phase ^ 0x9e3779b9) - 0.5) * step;
          var rowStart = Math.floor((bounds.minLat - offsetLat) / step) - 1;
          var rowEnd = Math.ceil((bounds.maxLat - offsetLat) / step) + 1;
          var seeds = [];

          for (var row = rowStart; row <= rowEnd; row++) {
            var lat = row * step + offsetLat;
            var stagger = (Math.abs(row) % 2) * lonStep * 0.5;
            var colStart = Math.floor((bounds.minLon - offsetLon - stagger) / lonStep) - 1;
            var colEnd = Math.ceil((bounds.maxLon - offsetLon - stagger) / lonStep) + 1;
            for (var col = colStart; col <= colEnd; col++) {
              var seed = phase ^ Math.imul(row + 4096, 73856093) ^ Math.imul(col + 4096, 19349663);
              var candidateLon = col * lonStep + offsetLon + stagger +
                (random01(seed) - 0.5) * lonStep * 0.34;
              var candidateLat = lat + (random01(seed ^ 0x85ebca6b) - 0.5) * step * 0.34;
              if (pointInPolygon(candidateLon, candidateLat, rings)) {
                seeds.push({
                  x: candidateLon * cosLat,
                  y: candidateLat,
                  latitude: candidateLat,
                  longitude: normalizeLon(candidateLon),
                  ownerId: ownerId,
                  ownerName: ownerName,
                  polygonIndex: polygonIndex
                });
              }
            }
          }

          // Small islands and narrow countries still receive at least one selectable cell.
          if (!seeds.length) {
            var fallbackLon = (bounds.minLon + bounds.maxLon) / 2;
            var fallbackLat = (bounds.minLat + bounds.maxLat) / 2;
            if (!pointInPolygon(fallbackLon, fallbackLat, rings)) {
              var outer = rings[0];
              fallbackLon = 0; fallbackLat = 0;
              for (var p = 0; p < outer.length - 1; p++) {
                fallbackLon += outer[p][0];
                fallbackLat += outer[p][1];
              }
              fallbackLon /= Math.max(1, outer.length - 1);
              fallbackLat /= Math.max(1, outer.length - 1);
            }
            seeds.push({
              x: fallbackLon * cosLat, y: fallbackLat,
              latitude: fallbackLat, longitude: normalizeLon(fallbackLon),
              ownerId: ownerId, ownerName: ownerName, polygonIndex: polygonIndex
            });
          }

          var componentId = ownerId + "-" + String(polygonIndex + 1).padStart(3, "0");
          var componentCells = seeds.map(function (seed, seedIndex) {
            var cellId = "LAND-CELL-" + ownerId + "-" +
              String(polygonIndex + 1).padStart(3, "0") + "-" +
              String(seedIndex + 1).padStart(4, "0");
            var polygon = buildCellPolygon(seed, seeds, step, cosLat);
            var cell = {
              id: cellId,
              ownerId: ownerId,
              ownerName: ownerName,
              componentId: componentId,
              centerLatitude: seed.latitude,
              centerLongitude: seed.longitude,
              polygon: polygon,
              admin1Id: null,
              strategicRegionId: null
            };
            cells.push(cell);
            cellById[cellId] = cell;
            return cell;
          });
          countries.push({
            id: ownerId, name: ownerName, feature: feature,
            rings: rings, cosLat: cosLat, seeds: seeds,
            cells: componentCells, componentId: componentId
          });
          countryById[ownerId] = countries[countries.length - 1];
        });
      });
      return { countryCount: countries.length, cellCount: cells.length };
    }

    function findAt(lon, lat, ownerId) {
      var normalized = normalizeLon(lon);
      var best = null, bestDistance = Infinity;
      for (var c = 0; c < countries.length; c++) {
        var country = countries[c];
        if (ownerId && country.id !== ownerId) continue;
        if (!pointInPolygon(normalized, lat, country.rings)) continue;
        var x = normalized * country.cosLat;
        for (var i = 0; i < country.seeds.length; i++) {
          var seed = country.seeds[i];
          var dx = x - seed.x, dy = lat - seed.y;
          // Longitude wraps at the date line.
          var wrappedDx = Math.min(Math.abs(dx), Math.abs(dx - 360 * country.cosLat), Math.abs(dx + 360 * country.cosLat));
          var distance = wrappedDx * wrappedDx + dy * dy;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = country.cells[i];
          }
        }
        if (best) return best;
      }
      return best;
    }

    function list() {
      return cells.map(function (cell) {
        return {
          id: cell.id, ownerId: cell.ownerId, ownerName: cell.ownerName,
          componentId: cell.componentId, centerLatitude: cell.centerLatitude,
          centerLongitude: cell.centerLongitude, admin1Id: cell.admin1Id,
          strategicRegionId: cell.strategicRegionId
        };
      });
    }

    return {
      build: build,
      findAt: findAt,
      getById: function (id) { return cellById[id] || null; },
      list: list,
      getCells: function () { return cells; },
      getCountries: function () { return countries; },
      getCountry: function (id) { return countryById[id] || null; },
      count: function () { return cells.length; }
    };
  }

  root.DeltaWarLandCells = { create: create };
})(window);
