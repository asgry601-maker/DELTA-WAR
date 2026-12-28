#!/usr/bin/env python3
"""Build a compact, offline Admin-1 layer from Natural Earth 10m data.

Source: Natural Earth 10m Admin-1 States/Provinces, public domain.
The source archive is fetched only during the desktop build; the installed game
uses the generated local JavaScript data file and never contacts the network.
"""
from pathlib import Path
import json
import shutil
import tempfile
import urllib.request
import zipfile

import shapefile
from shapely.geometry import shape, mapping

ROOT = Path(__file__).resolve().parents[1]
WORLD_MAP = ROOT / "data" / "world-map.js"
OUTPUT = ROOT / "data" / "world-provinces.js"
URLS = [
    "https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip",
    "https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_1_states_provinces.zip",
]
SMALL_COUNTRY_CODES = {"AND", "BHR", "BRN", "LIE", "LUX", "MCO", "MLT", "SGP", "SMR", "VAT"}
MIN_COUNTRY_AREA_KM2 = 12000
CODE_ALIASES = {"SSD": "SDS", "PSE": "PSX", "XKX": "KOS"}
SIMPLIFY_TOLERANCE = 0.018


def field(record, *names):
    lower = {str(k).lower(): v for k, v in record.items()}
    for name in names:
        value = lower.get(name.lower())
        if value not in (None, ""):
            return value
    return None


def country_areas():
    raw = WORLD_MAP.read_text(encoding="utf-8")
    payload = json.loads(raw.split("=", 1)[1].strip().rstrip(";"))
    areas = {}
    for feature in payload.get("features", []):
        props = feature.get("properties", {})
        code = str(props.get("ADM0_A3") or props.get("ISO_A3_EH") or props.get("ISO_A3") or "").upper()
        area = props.get("AREA_KM2")
        try:
            if code and area is not None:
                areas[code] = float(area)
        except (TypeError, ValueError):
            pass
    return areas


def round_geometry(value, digits=4):
    if isinstance(value, (list, tuple)):
        if len(value) >= 2 and isinstance(value[0], (int, float)) and isinstance(value[1], (int, float)):
            return [round(float(value[0]), digits), round(float(value[1]), digits)]
        return [round_geometry(item, digits) for item in value]
    return value


def download_archive(destination):
    last_error = None
    for url in URLS:
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "DELTA-WAR-offline-map-builder/1.0"})
            with urllib.request.urlopen(request, timeout=120) as response, destination.open("wb") as target:
                shutil.copyfileobj(response, target)
            if destination.stat().st_size > 1000000:
                return
        except Exception as exc:
            last_error = exc
            if destination.exists():
                destination.unlink()
    raise RuntimeError("Could not download Natural Earth Admin-1 source archive: " + str(last_error))


def main():
    areas = country_areas()
    with tempfile.TemporaryDirectory(prefix="delta-war-admin1-") as temp:
        temp_dir = Path(temp)
        archive = temp_dir / "admin1.zip"
        download_archive(archive)
        with zipfile.ZipFile(archive) as zipped:
            zipped.extractall(temp_dir)
        shp_path = next(temp_dir.rglob("ne_10m_admin_1_states_provinces.shp"), None)
        if shp_path is None:
            raise RuntimeError("Natural Earth archive did not contain the expected Admin-1 shapefile")
        reader = shapefile.Reader(str(shp_path), encoding="utf-8")
        fields = [item[0] for item in reader.fields[1:]]
        output_features = []
        skipped_small = set()
        for item in reader.iterShapeRecords():
            record = dict(zip(fields, item.record))
            code = str(field(record, "adm0_a3", "adm0_a3_us", "gu_a3") or "").strip().upper()
            code = CODE_ALIASES.get(code, code)
            if not code:
                continue
            area = areas.get(code)
            if area is not None and area < MIN_COUNTRY_AREA_KM2:
                skipped_small.add(code)
                continue
            if code in SMALL_COUNTRY_CODES:
                skipped_small.add(code)
                continue
            name = field(record, "name_en", "name", "name_local", "name_1")
            if not name:
                continue
            try:
                geometry = shape(item.shape.__geo_interface__)
                if geometry.is_empty:
                    continue
                if not geometry.is_valid:
                    geometry = geometry.buffer(0)
                geometry = geometry.simplify(SIMPLIFY_TOLERANCE, preserve_topology=True)
                if geometry.is_empty:
                    continue
                geom = mapping(geometry)
            except Exception:
                continue
            props = {
                "ADM0_A3": code,
                "NAME_1": str(name),
                "NAME_LOCAL": str(field(record, "name", "name_local") or name),
                "TYPE_1": str(field(record, "type_en", "type_1", "type") or "Administrative division"),
                "ISO_3166_2": str(field(record, "iso_3166_2") or ""),
                "ADM1_CODE": str(field(record, "adm1_code") or ""),
            }
            output_features.append({
                "type": "Feature",
                "properties": props,
                "geometry": {"type": geom["type"], "coordinates": round_geometry(geom["coordinates"])},
            })
        reader.close()
        if not output_features:
            raise RuntimeError("No Admin-1 features survived country matching and simplification")
        payload = {"type": "FeatureCollection", "name": "Natural Earth 10m Admin-1", "features": output_features}
        OUTPUT.write_text("window.DeltaWarAdmin1 = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
        print("Prepared %s offline province/state features; omitted small countries: %s" % (
            len(output_features), ", ".join(sorted(skipped_small)) or "none"
        ))
        print("Output: %s (%s bytes)" % (OUTPUT, OUTPUT.stat().st_size))


if __name__ == "__main__":
    main()
