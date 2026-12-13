"""Overture Places (GeoJSONSeq do `overturemaps download -t place`) → base de parceiros do app.

Uso: python -I scripts/overture_locais.py <codigo_ibge> <places.geojsonseq> <bairros.json> <saida.json> <release>
Mantém só segmentos parceiros (beleza e treino), confiança >= 0.5 e dentro de um bairro (polígonos do OSM).
Licença dos dados: Overture Places (CDLA Permissive 2.0). Requer shapely.
"""
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from urllib.parse import urlparse

from shapely.geometry import Point, shape
from shapely.strtree import STRtree

BY_TAXONOMY = {
    "hair_salon": "salao", "beauty_salon": "salao", "hair_extensions": "salao",
    "nail_salon": "esmalteria",
    "skin_care_and_makeup": "estudio_beleza", "laser_hair_removal": "estudio_beleza", "hair_removal": "estudio_beleza",
    "waxing": "estudio_beleza", "tanning_salon": "estudio_beleza",
    "makeup_artist": "maquiagem",
    "gym": "academia",
    "pilates_studio": "estudio_treino", "yoga_studio": "estudio_treino", "boot_camp": "estudio_treino",
    "fitness_trainer": "estudio_treino", "dance_studio": "estudio_treino", "boxing_class": "estudio_treino",
    "cycling_class": "estudio_treino",
    "sporting_goods_store": "loja_esportiva", "sportswear_store": "loja_esportiva",
}
# Design de sobrancelha e cílios não têm categoria própria: vêm pelo nome.
BROW = re.compile(r"sobrancelh|brow|c[ií]lios|lash", re.I)
MIN_CONFIDENCE = 0.5


def fold(s):
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower().strip()


def channel(p):
    socials = p.get("socials") or []
    insta = next((s for s in socials if "instagram.com" in s), None)
    if insta:
        handle = urlparse(insta).path.strip("/").split("/")[0]
        if handle:
            return f"Instagram @{handle}"
    site = (p.get("websites") or [None])[0]
    if site:
        host = urlparse(site if "://" in site else f"http://{site}").netloc.removeprefix("www.")
        if host and not any(h in host for h in ("facebook.com", "instagram.com", "wa.me", "whatsapp")):
            return host
    if any("facebook.com" in s for s in socials):
        return "Página no Facebook"
    return None


def main(code, src, districts_path, out, release):
    feats = json.load(open(districts_path, encoding="utf-8"))["features"]
    polys = [shape(f["geometry"]) for f in feats]
    names = [f["properties"]["name"] for f in feats]
    tree = STRtree(polys)
    rows, seen, counts = [], {}, {}
    for line in open(src, encoding="utf-8"):
        line = line.strip().lstrip("\x1e")
        if not line:
            continue
        o = json.loads(line)
        p = o["properties"]
        if (p.get("confidence") or 0) < MIN_CONFIDENCE:
            continue
        if (p.get("operating_status") or "open") not in ("open",):
            continue
        tax = (p.get("taxonomy") or {}).get("primary")
        name = ((p.get("names") or {}).get("primary") or "").strip()
        if not name:
            continue
        segment = BY_TAXONOMY.get(tax)
        if segment in ("salao", "estudio_beleza", None) and BROW.search(name) and (segment or tax in ("beauty_salon",)):
            segment = "sobrancelha"
        if not segment:
            continue
        g = o["geometry"]
        if g["type"] != "Point":
            continue
        lng, lat = g["coordinates"][:2]
        pt = Point(lng, lat)
        district = None
        for i in tree.query(pt):
            if polys[i].contains(pt):
                district = names[i]
                break
        # Fora dos bairros (inclui cidades vizinhas que caem no retângulo baixado): o app não usa.
        if not district:
            continue
        # Mesmo nome a menos de ~40 m: duplicata de fontes diferentes.
        key = fold(name)
        dup = next((r for r in seen.get(key, []) if abs(r[3] - lng) < 0.0004 and abs(r[4] - lat) < 0.0004), None)
        if dup:
            continue
        row = [o.get("id") or p.get("id"), name, segment, round(lng, 6), round(lat, 6), district, channel(p)]
        seen.setdefault(key, []).append(row)
        rows.append(row)
        counts[segment] = counts.get(segment, 0) + 1
    rows.sort(key=lambda r: (r[5], fold(r[1])))
    doc = {
        "municipalityCode": code,
        "source": f"Overture Places {release} (CDLA Permissive 2.0)",
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "fields": ["id", "name", "segment", "lng", "lat", "district", "channel"],
        "places": rows,
    }
    json.dump(doc, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(code, len(rows), "locais nos bairros ·", counts)


if __name__ == "__main__":
    main(*sys.argv[1:])
