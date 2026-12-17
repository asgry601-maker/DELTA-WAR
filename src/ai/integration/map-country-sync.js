(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
function read(properties, keys) {
  for (var i = 0; i < keys.length; i += 1) {
    var value = properties[keys[i]];
    if (value !== undefined && value !== null && String(value).trim() !== "" && String(value) !== "-99") return String(value).trim();
  }
  return null;
}
function collectBounds(geometry) {
  var bbox = geometry && geometry.bbox;
  if (!Array.isArray(bbox) || bbox.length < 4) return null;
  var minLon = Number(bbox[0]), minLat = Number(bbox[1]);
  var maxLon = Number(bbox[2]), maxLat = Number(bbox[3]);
  if (![minLon,minLat,maxLon,maxLat].every(isFinite)) return null;
  return {
    minLon:minLon,maxLon:maxLon,minLat:minLat,maxLat:maxLat,
    center:{longitude:(minLon+maxLon)/2,latitude:(minLat+maxLat)/2}
  };
}
function fromFeature(feature) {
  var properties = feature && feature.properties || {};
  var iso3 = read(properties, ["ADM0_A3", "ISO_A3", "ISO_A3_EH", "SOV_A3", "GU_A3"]);
  var name = read(properties, ["ADMIN", "NAME", "NAME_EN", "SOVEREIGNT"]);
  if (!iso3 || !/^[A-Za-z]{3}$/.test(iso3) || !name) return null;
  var iso2 = read(properties, ["ISO_A2_EH", "ISO_A2"]);
  if (iso2 && !/^[A-Za-z]{2}$/.test(iso2)) iso2 = null;
  return {
    countryId: "country-" + iso3.toLowerCase(),
    identity: {
      countryId: "country-" + iso3.toLowerCase(),
      name: name,
      iso2: iso2,
      iso3: iso3.toUpperCase(),
      flag: null,
      capital: read(properties, ["CAPITAL"]),
      politicalStatus: "map_registered"
    },
    geography: {
      source: "natural-earth-map",
      continent: read(properties, ["CONTINENT"]),
      region: read(properties, ["REGION_UN", "SUBREGION"]),
      bounds: collectBounds(feature.geometry),
      mapFeatureId: feature.id === undefined ? null : String(feature.id)
    }
  };
}
function fromFeatures(features) {
  var byId = {}, result = [];
  (Array.isArray(features) ? features : []).forEach(function (feature) {
    var record = fromFeature(feature);
    if (!record || byId[record.countryId]) return;
    byId[record.countryId] = true;
    result.push(record);
  });
  return result;
}
ns.MapCountrySync = { fromFeature: fromFeature, fromFeatures: fromFeatures };
}(typeof window !== "undefined" ? window : this));
