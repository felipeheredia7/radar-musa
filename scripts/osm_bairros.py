"""Bairros do OpenStreetMap (relações admin_level=10, resposta "out geom" do Overpass) → GeoJSON do app.

Uso: python scripts/osm_bairros.py <codigo_ibge> <bairros.osm.json> <saida.json> [existente.json]
Com `existente.json`, os bairros que já existem nele são mantidos como estão (a cena gravada não muda).
Requer shapely.
"""
import json
import sys

from shapely.geometry import LineString, MultiPolygon, mapping
from shapely.ops import polygonize, unary_union


def rnd(obj):
    if isinstance(obj, (list, tuple)):
        if obj and isinstance(obj[0], float):
            return [round(obj[0], 5), round(obj[1], 5)]
        return [rnd(x) for x in obj]
    return obj


def main(code, src, out, keep=None):
    data = json.load(open(src, encoding="utf-8"))
    kept = json.load(open(keep, encoding="utf-8"))["features"] if keep else []
    have = {f["properties"]["name"] for f in kept}
    feats = list(kept)
    skipped = []
    for rel in data["elements"]:
        name = rel.get("tags", {}).get("name")
        if not name or name in have:
            continue
        lines = [
            LineString([(p["lon"], p["lat"]) for p in m["geometry"]])
            for m in rel.get("members", [])
            if m.get("type") == "way" and m.get("role") in ("outer", "") and len(m.get("geometry", [])) > 1
        ]
        polys = list(polygonize(unary_union(lines)))
        if not polys:
            skipped.append(name)
            continue
        geom = unary_union(polys).simplify(0.00008, preserve_topology=True)
        if geom.is_empty:
            skipped.append(name)
            continue
        if geom.geom_type == "Polygon":
            geom = MultiPolygon([geom]) if False else geom
        g = mapping(geom)
        feats.append({
            "type": "Feature",
            "properties": {"name": name, "osmId": f"relation/{rel['id']}", "municipalityCode": code, "source": "OpenStreetMap (ODbL)"},
            "geometry": {"type": g["type"], "coordinates": rnd(g["coordinates"])},
        })
        have.add(name)
    feats.sort(key=lambda f: f["properties"]["name"])
    json.dump({"type": "FeatureCollection", "features": feats}, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(code, len(feats), "bairros", "· sem polígono:", skipped)


if __name__ == "__main__":
    main(*sys.argv[1:])
