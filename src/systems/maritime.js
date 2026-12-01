(function () {
  "use strict";

  // Maritime simulation rules are deliberately separate from globe rendering.
  // Military vessels follow player-confirmed hex waypoints; civilian/commercial
  // vessels follow automatic continuous shipping lanes and never require hex orders.
  var vessels = {};
  var lanes = {};
  var waterValidator = null;

  function setWaterValidator(validator) {
    if (typeof validator !== "function") throw new Error("Water validator must be a function.");
    waterValidator = validator;
  }

  function assertWaterPath(path) {
    if (!waterValidator) throw new Error("Cannot register a vessel or lane before land/water data is ready.");
    for (var i = 0; i < path.length; i++) {
      if (!waterValidator(path[i].latitude, path[i].longitude)) {
        throw new Error("Maritime route waypoint " + (i + 1) + " is on land.");
      }
      if (i === 0) continue;
      var segmentLength = distanceRadians(path[i - 1], path[i]);
      var samples = Math.max(1, Math.ceil(segmentLength / (0.1 * Math.PI / 180)));
      for (var step = 1; step < samples; step++) {
        var sample = interpolate(path[i - 1], path[i], step / samples);
        if (!waterValidator(sample.latitude, sample.longitude)) {
          throw new Error("Maritime route crosses land between waypoints " + i + " and " + (i + 1) + ".");
        }
      }
    }
  }

  function copyPoint(point) {
    return { latitude: Number(point.latitude), longitude: Number(point.longitude) };
  }

  function validPoint(point) {
    return point && isFinite(Number(point.latitude)) && isFinite(Number(point.longitude)) &&
      Math.abs(Number(point.latitude)) <= 90 && Math.abs(Number(point.longitude)) <= 180;
  }

  function toVector(point) {
    var lat = point.latitude * Math.PI / 180;
    var lon = point.longitude * Math.PI / 180;
    return {
      x: Math.cos(lat) * Math.cos(lon),
      y: Math.sin(lat),
      z: -Math.cos(lat) * Math.sin(lon)
    };
  }

  function toPoint(v) {
    var length = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1;
    var x = v.x / length, y = v.y / length, z = v.z / length;
    return {
      latitude: Math.asin(Math.max(-1, Math.min(1, y))) * 180 / Math.PI,
      longitude: Math.atan2(-z, x) * 180 / Math.PI
    };
  }

  function distanceRadians(a, b) {
    var va = toVector(a), vb = toVector(b);
    var dot = Math.max(-1, Math.min(1, va.x * vb.x + va.y * vb.y + va.z * vb.z));
    return Math.acos(dot);
  }

  function interpolate(a, b, t) {
    var va = toVector(a), vb = toVector(b);
    var dot = Math.max(-1, Math.min(1, va.x * vb.x + va.y * vb.y + va.z * vb.z));
    var angle = Math.acos(dot);
    if (angle < 0.000001) return copyPoint(a);
    var sinAngle = Math.sin(angle);
    var wa = Math.sin((1 - t) * angle) / sinAngle;
    var wb = Math.sin(t * angle) / sinAngle;
    return toPoint({ x: va.x * wa + vb.x * wb, y: va.y * wa + vb.y * wb, z: va.z * wa + vb.z * wb });
  }

  function normalizePath(path) {
    if (!Array.isArray(path) || path.length < 2) throw new Error("A maritime path needs at least two waypoints.");
    var result = path.map(copyPoint);
    result.forEach(function (point) {
      if (!validPoint(point)) throw new Error("Invalid latitude/longitude in maritime path.");
    });
    return result;
  }

  function pathLength(path) {
    var total = 0;
    for (var i = 1; i < path.length; i++) total += distanceRadians(path[i - 1], path[i]);
    return total;
  }

  function positionOnPath(path, progress) {
    var lengths = [];
    var total = 0;
    for (var i = 1; i < path.length; i++) {
      var length = distanceRadians(path[i - 1], path[i]);
      lengths.push(length);
      total += length;
    }
    if (!total) return copyPoint(path[path.length - 1]);
    var remaining = Math.max(0, Math.min(1, progress)) * total;
    for (var j = 0; j < lengths.length; j++) {
      if (remaining <= lengths[j] || j === lengths.length - 1) {
        return interpolate(path[j], path[j + 1], lengths[j] ? remaining / lengths[j] : 1);
      }
      remaining -= lengths[j];
    }
    return copyPoint(path[path.length - 1]);
  }

  function registerLane(id, config) {
    if (!id || !config || !config.path) throw new Error("Shipping lane needs an ID and path.");
    var lanePath = normalizePath(config.path);
    assertWaterPath(lanePath);
    lanes[id] = { id: id, name: config.name || id, path: lanePath, loop: config.loop !== false };
    return lanes[id];
  }

  function registerVessel(config) {
    if (!config || !config.id) throw new Error("Vessel ID is required.");
    if (vessels[config.id]) throw new Error("Vessel ID already exists: " + config.id);
    var type = config.type;
    if (type !== "military" && type !== "commercial" && type !== "civilian") {
      throw new Error("Vessel type must be military, commercial, or civilian.");
    }
    var path;
    if (type === "military") {
      if (!Array.isArray(config.hexRoute) || config.hexRoute.length < 2) {
        throw new Error("Military vessels require a player-confirmed hex route.");
      }
      path = normalizePath(config.hexRoute);
      assertWaterPath(path);
    } else {
      var lane = lanes[config.laneId];
      if (!lane) throw new Error("Commercial and civilian vessels require an existing automatic shipping lane.");
      path = lane.path.slice();
      assertWaterPath(path);
    }
    vessels[config.id] = {
      id: config.id,
      name: config.name || config.id,
      type: type,
      className: config.className || (type === "military" ? "Naval vessel" : "Merchant vessel"),
      origin: config.origin || path[0].name || "Origin",
      destination: config.destination || path[path.length - 1].name || "Destination",
      laneId: type === "military" ? null : config.laneId,
      path: path,
      loop: type === "military" ? false : !!lanes[config.laneId].loop,
      speed: Math.max(0.00001, Number(config.speed) || (type === "military" ? 0.012 : 0.008)),
      progress: 0,
      moving: true,
      pendingPath: null,
      position: copyPoint(path[0])
    };
    return getVessel(config.id);
  }

  function getVessel(id) {
    var vessel = vessels[id];
    if (!vessel) return null;
    return {
      id: vessel.id, name: vessel.name, type: vessel.type, className: vessel.className,
      origin: vessel.origin, destination: vessel.destination, laneId: vessel.laneId,
      progress: vessel.progress, moving: vessel.moving,
      hasPendingRoute: !!vessel.pendingPath,
      position: copyPoint(vessel.position),
      path: vessel.path.map(copyPoint),
      pendingPath: vessel.pendingPath ? vessel.pendingPath.map(copyPoint) : null
    };
  }

  function update(deltaSeconds) {
    var dt = Math.max(0, Math.min(1, Number(deltaSeconds) || 0));
    Object.keys(vessels).forEach(function (id) {
      var vessel = vessels[id];
      if (!vessel.moving) return;
      var length = pathLength(vessel.path) || 1;
      vessel.progress += vessel.speed * dt / length;
      if (vessel.progress >= 1) {
        if (vessel.loop) {
          vessel.progress = vessel.progress % 1;
        } else if (vessel.pendingPath && vessel.pendingPath.length >= 2) {
          // Finish the active order at its original endpoint, then continue from
          // that exact point onto the queued order. Never teleport to its start.
          vessel.position = copyPoint(vessel.path[vessel.path.length - 1]);
          vessel.path = vessel.pendingPath;
          vessel.pendingPath = null;
          vessel.progress = 0;
          vessel.loop = false;
        } else {
          vessel.progress = 1;
          vessel.moving = false;
        }
      }
      vessel.position = positionOnPath(vessel.path, vessel.progress);
    });
  }

  function setRoute(id, route) {
    var vessel = vessels[id];
    if (!vessel) throw new Error("Selected vessel was not found.");
    if (vessel.type !== "military") throw new Error("Only military vessels accept player-planned routes.");
    var requestedPath = normalizePath(route.map(function (point) {
      return { latitude: point.latitude, longitude: point.longitude };
    }));

    // A replacement order received while the ship is underway is queued behind
    // the active route. The next order starts at the active route's endpoint,
    // not at the first clicked waypoint, so the 3D vessel never teleports.
    var anchor = vessel.moving
      ? copyPoint(vessel.path[vessel.path.length - 1])
      : copyPoint(vessel.position);
    var queuedPath = [anchor].concat(requestedPath.slice(1));
    if (queuedPath.length < 2) queuedPath.push(copyPoint(requestedPath[requestedPath.length - 1]));
    assertWaterPath(queuedPath);

    if (vessel.moving) {
      vessel.pendingPath = queuedPath;
    } else {
      vessel.path = queuedPath;
      vessel.pendingPath = null;
      vessel.progress = 0;
      vessel.position = copyPoint(anchor);
      vessel.moving = true;
    }
    vessel.origin = route[0].name || vessel.origin;
    vessel.destination = route[route.length - 1].name || vessel.destination;
    vessel.loop = false;
    return getVessel(id);
  }

  function setMoving(id, moving) {
    if (!vessels[id]) return false;
    vessels[id].moving = !!moving;
    return true;
  }

  function getVesselRoute(id) {
    var vessel = vessels[id];
    return vessel ? vessel.path.map(copyPoint) : [];
  }

  function listVessels() {
    return Object.keys(vessels).map(getVessel);
  }

  window.DeltaWarMaritime = {
    registerLane: registerLane,
    setWaterValidator: setWaterValidator,
    registerVessel: registerVessel,
    getVessel: getVessel,
    listVessels: listVessels,
    getVesselRoute: getVesselRoute,
    setMoving: setMoving,
    setRoute: setRoute,
    update: update
  };
})();