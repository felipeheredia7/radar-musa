"""Locais parceiros e bairros reais de todos os municípios do Brasil → arquivos estáticos do app.

Fontes:
  - Overture Maps, release indicado (places: CDLA Permissive 2.0; divisions: ODbL, via OpenStreetMap)
  - IBGE Malhas v3: contorno oficial de cada município, com o código IBGE

Uso (Python com duckdb; o primeiro passo lê o Overture no S3 público, sem chave):
  python -I scripts/overture_brasil.py baixar <pasta_dados> [release]
  python -I scripts/overture_brasil.py gerar  <pasta_dados> <pasta_public> [release]

Saída: <public>/locais/{ibge}.json e <public>/bairros/{ibge}.json, só para municípios com dado.
"""
import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import duckdb

RELEASE = '2026-11-18.0'
BR = (-74.1, -33.8, -28.6, 5.4)  # inclui Fernando de Noronha e Trindade

BY_TAXONOMY = {
    'hair_salon': 'salao', 'beauty_salon': 'salao', 'hair_extensions': 'salao', 'barber': 'salao',
    'nail_salon': 'esmalteria',
    'skin_care_and_makeup': 'estudio_beleza', 'laser_hair_removal': 'estudio_beleza', 'hair_removal': 'estudio_beleza',
    'waxing': 'estudio_beleza', 'tanning_salon': 'estudio_beleza', 'eyelash_service': 'sobrancelha',
    'eyebrow_service': 'sobrancelha', 'makeup_artist': 'maquiagem',
    'gym': 'academia',
    'pilates_studio': 'estudio_treino', 'yoga_studio': 'estudio_treino', 'boot_camp': 'estudio_treino',
    'fitness_trainer': 'estudio_treino', 'dance_studio': 'estudio_treino', 'boxing_class': 'estudio_treino',
    'cycling_class': 'estudio_treino',
    'sporting_goods_store': 'loja_esportiva', 'sportswear_store': 'loja_esportiva',
}
MIN_CONFIDENCE = 0.5
IBGE_MALHA = ('https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR'
              '?formato=application/vnd.geo+json&qualidade=intermediaria&intrarregiao=municipio')


def connect():
    c = duckdb.connect()
    c.sql("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
    return c


def baixar(data, release=RELEASE):
    data = Path(data)
    data.mkdir(parents=True, exist_ok=True)
    c = connect()
    r = f's3://overturemaps-us-west-2/release/{release}'
    x0, y0, x1, y1 = BR
    bbox = f'bbox.xmin BETWEEN {x0} AND {x1} AND bbox.ymin BETWEEN {y0} AND {y1}'
    cats = ', '.join(f"'{k}'" for k in BY_TAXONOMY)
    if not (data / 'places.parquet').exists():
        c.sql(f"""COPY (
            SELECT id, names.primary AS name, taxonomy.primary AS category, socials, websites, phones,
                   ST_X(geometry) AS lng, ST_Y(geometry) AS lat
            FROM read_parquet('{r}/theme=places/type=place/*', hive_partitioning=1)
            WHERE {bbox} AND confidence >= {MIN_CONFIDENCE}
              AND coalesce(operating_status, 'open') = 'open'
              AND names.primary IS NOT NULL
              AND (taxonomy.primary IN ({cats})
                   OR regexp_matches(lower(names.primary), 'sobrancelh|c[ií]lios|lash|brow'))
        ) TO '{(data / 'places.parquet').as_posix()}' (FORMAT parquet)""")
        print('locais:', c.sql(f"SELECT count(*) FROM '{(data / 'places.parquet').as_posix()}'").fetchone()[0])
    if not (data / 'bairros.parquet').exists():
        c.sql(f"""COPY (
            SELECT id, names.primary AS name, subtype, ST_AsWKB(ST_SimplifyPreserveTopology(geometry, 0.00008)) AS wkb
            FROM read_parquet('{r}/theme=divisions/type=division_area/*', hive_partitioning=1)
            WHERE country = 'BR' AND subtype IN ('neighborhood', 'macrohood') AND names.primary IS NOT NULL
        ) TO '{(data / 'bairros.parquet').as_posix()}' (FORMAT parquet)""")
        print('bairros:', c.sql(f"SELECT count(*) FROM '{(data / 'bairros.parquet').as_posix()}'").fetchone()[0])
    if not (data / 'municipios.geojson').exists():
        with urllib.request.urlopen(IBGE_MALHA, timeout=300) as res:
            (data / 'municipios.geojson').write_bytes(res.read())
        print('municípios: malha do IBGE baixada')


def channel(socials, websites, phones):
    for s in socials or []:
        if 'instagram.com' in s:
            handle = s.split('instagram.com/', 1)[-1].strip('/').split('/')[0].split('?')[0]
            if handle:
                return f'Instagram @{handle}'
    for w in websites or []:
        host = w.split('://', 1)[-1].split('/')[0].removeprefix('www.')
        if host and not any(h in host for h in ('facebook.com', 'instagram.com', 'wa.me', 'whatsapp')):
            return host
    if any('facebook.com' in s for s in socials or []):
        return 'Página no Facebook'
    if phones:
        return 'Telefone comercial'
    return None


def segment(category, name):
    seg = BY_TAXONOMY.get(category)
    low = name.lower()
    if seg in ('salao', 'estudio_beleza', None) and any(k in low for k in ('sobrancelh', 'cílios', 'cilios', 'lash', 'brow')):
        return 'sobrancelha'
    if seg == 'salao' and any(k in low for k in ('esmalt', 'unhas', 'nail')):
        return 'esmalteria'
    return seg


def rnd(coords):
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], 5), round(coords[1], 5)]
    return [rnd(x) for x in coords]


def gerar(data, public, release=RELEASE):
    data, public = Path(data), Path(public)
    c = connect()
    c.sql(f"""CREATE TABLE mun AS
        SELECT CAST(properties.codarea AS VARCHAR) AS code, geom
        FROM (SELECT unnest(features, recursive := false) AS f FROM read_json('{(data / 'municipios.geojson').as_posix()}', maximum_object_size=1000000000))
        , LATERAL (SELECT f.properties AS properties, ST_GeomFromGeoJSON(to_json(f.geometry)) AS geom)""")
    c.sql('CREATE INDEX mun_idx ON mun USING RTREE (geom)')
    c.sql(f"""CREATE TABLE bai AS
        SELECT b.name, b.subtype, ST_GeomFromWKB(b.wkb) AS geom
        FROM '{(data / 'bairros.parquet').as_posix()}' b""")
    # Bairro pertence ao município que contém o seu ponto interior.
    c.sql("""CREATE TABLE bai_mun AS
        SELECT m.code, b.name, b.subtype, b.geom
        FROM bai b JOIN mun m ON ST_Contains(m.geom, ST_PointOnSurface(b.geom))""")
    c.sql('CREATE INDEX bai_mun_idx ON bai_mun USING RTREE (geom)')
    c.sql(f"""CREATE TABLE pl AS
        SELECT p.*, ST_Point(p.lng, p.lat) AS pt FROM '{(data / 'places.parquet').as_posix()}' p""")
    c.sql('CREATE TABLE pl_mun AS SELECT m.code, p.* FROM pl p JOIN mun m ON ST_Contains(m.geom, p.pt)')
    # O Overture traz dois níveis (macrohood e neighborhood) e o que é "bairro" muda por cidade:
    # em Porto Alegre os bairros oficiais são macrohood. Fica o nível que cobre mais locais da cidade.
    c.sql("""CREATE TABLE cover AS
        SELECT b.code, b.subtype, count(DISTINCT p.id) AS n
        FROM bai_mun b JOIN pl_mun p ON p.code = b.code AND ST_Contains(b.geom, p.pt)
        GROUP BY 1, 2""")
    c.sql("""CREATE TABLE pick AS
        SELECT code, arg_max(subtype, n * 10 + CASE subtype WHEN 'macrohood' THEN 1 ELSE 0 END) AS subtype
        FROM (SELECT DISTINCT b.code, b.subtype, coalesce(c.n, 0) AS n
              FROM bai_mun b LEFT JOIN cover c USING (code, subtype))
        GROUP BY code""")
    c.sql('CREATE TABLE dist AS SELECT b.* FROM bai_mun b JOIN pick k USING (code, subtype)')
    c.sql('CREATE INDEX dist_idx ON dist USING RTREE (geom)')
    rows = c.sql("""
        SELECT p.code, p.id, p.name, p.category, p.socials, p.websites, p.phones, p.lng, p.lat,
               (SELECT d.name FROM dist d WHERE d.code = p.code AND ST_Contains(d.geom, p.pt) ORDER BY ST_Area(d.geom) LIMIT 1) AS district
        FROM pl_mun p""").fetchall()

    stamp = datetime.now(timezone.utc).isoformat(timespec='seconds')
    source = f'Overture Places {release}'
    by_city = {}
    for code, pid, name, cat, socials, websites, phones, lng, lat, district in rows:
        name = (name or '').strip()
        seg = segment(cat, name)
        if not name or not seg:
            continue
        by_city.setdefault(code, []).append(
            [pid, name, seg, round(lng, 6), round(lat, 6), district, channel(socials, websites, phones)])

    (public / 'locais').mkdir(parents=True, exist_ok=True)
    (public / 'bairros').mkdir(parents=True, exist_ok=True)
    for old in list((public / 'locais').glob('*.json')) + list((public / 'bairros').glob('*.json')):
        old.unlink()
    total = 0
    for code, places in by_city.items():
        places.sort(key=lambda r: (r[5] or '~', r[1]))
        doc = {'municipalityCode': code, 'source': source, 'fetchedAt': stamp,
               'fields': ['id', 'name', 'segment', 'lng', 'lat', 'district', 'channel'], 'places': places}
        (public / 'locais' / f'{code}.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        total += len(places)

    cities = 0
    for (code,) in c.sql('SELECT DISTINCT code FROM dist').fetchall():
        feats = []
        seen = set()
        for name, gj in c.sql('SELECT name, ST_AsGeoJSON(geom) FROM dist WHERE code = ? ORDER BY name', params=[code]).fetchall():
            if name in seen:
                continue
            seen.add(name)
            g = json.loads(gj)
            if g['type'] not in ('Polygon', 'MultiPolygon'):
                continue
            feats.append({'type': 'Feature',
                          'properties': {'name': name, 'municipalityCode': code, 'source': 'Overture Divisions (OpenStreetMap, ODbL)'},
                          'geometry': {'type': g['type'], 'coordinates': rnd(g['coordinates'])}})
        if feats:
            (public / 'bairros' / f'{code}.json').write_text(
                json.dumps({'type': 'FeatureCollection', 'features': feats}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            cities += 1
    print(f'{len(by_city)} municípios com locais ({total} locais) · {cities} municípios com bairros')


if __name__ == '__main__':
    cmd, *args = sys.argv[1:]
    {'baixar': baixar, 'gerar': gerar}[cmd](*args)
