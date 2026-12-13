// Baixa e guarda em cache os dados territoriais reais usados pelo Radar Musa.
// Fontes: IBGE (Localidades, SIDRA 6579, Malhas v3) e OpenStreetMap (Overpass, ODbL).
// Uso: node scripts/fetch-territory.mjs
import { mkdir, writeFile } from 'node:fs/promises'
import osmtogeojson from 'osmtogeojson'

const OUT = new URL('../src/data/territory/', import.meta.url)
const IBGE = 'https://servicodados.ibge.gov.br/api'
const UA = { 'User-Agent': 'radar-musa-dev/0.1 (dados em cache local)' }

// Municípios com mapa detalhado na primeira versão.
const FOCUS = [
  { code: '4314902', slug: 'porto-alegre' },
  { code: '4305108', slug: 'caxias-do-sul' },
  { code: '4309100', slug: 'gramado' },
]
// Bairros de Porto Alegre usados na cena (nomes como no OSM).
const DISTRICTS = ['Moinhos de Vento', 'Rio Branco']

async function getJson(url, init) {
  const res = await fetch(url, { ...init, headers: { ...UA, ...(init?.headers ?? {}) } })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} em ${url}`)
  return res.json()
}

const round = (n) => Math.round(n * 1e5) / 1e5
function roundCoords(geom) {
  const walk = (c) => (typeof c[0] === 'number' ? [round(c[0]), round(c[1])] : c.map(walk))
  return { ...geom, coordinates: walk(geom.coordinates) }
}
function bbox(geom) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0])
      minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1])
    } else c.forEach(walk)
  }
  walk(geom.coordinates)
  return [round(minX), round(minY), round(maxX), round(maxY)]
}

async function municipalities() {
  const list = await getJson(`${IBGE}/v1/localidades/municipios?view=nivelado`)
  const pop = await getJson(`${IBGE}/v3/agregados/6579/periodos/-1/variaveis/9324?localidades=N6[all]`)
  const series = pop[0].resultados[0].series
  const popYear = Object.keys(series[0].serie)[0]
  const popByCode = new Map(series.map((s) => [s.localidade.id, Number(s.serie[popYear]) || null]))
  const rows = list.map((m) => ({
    code: String(m['municipio-id']),
    name: m['municipio-nome'],
    uf: m['UF-sigla'],
    population: popByCode.get(String(m['municipio-id'])) ?? null,
  }))
  rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return { source: 'IBGE Localidades + SIDRA 6579', populationYear: Number(popYear), fetchedAt: new Date().toISOString(), rows }
}

async function outline(code) {
  const gj = await getJson(
    `${IBGE}/v3/malhas/municipios/${code}?formato=application/vnd.geo+json&qualidade=intermediaria`,
  )
  const geom = roundCoords(gj.features[0].geometry)
  return { type: 'Feature', properties: { code, source: 'IBGE Malhas v3' }, bbox: bbox(geom), geometry: geom }
}


await mkdir(OUT, { recursive: true })
const save = (name, data) => writeFile(new URL(name, OUT), JSON.stringify(data))

const muni = await municipalities()
await save('municipalities.json', muni)
console.log(`municípios: ${muni.rows.length} (população ${muni.populationYear})`)

const outlines = []
for (const f of FOCUS) outlines.push({ ...(await outline(f.code)), id: f.slug })
await save('outlines.json', { type: 'FeatureCollection', features: outlines })
console.log(`contornos: ${outlines.map((o) => o.id).join(', ')}`)

// Bairros de todos os municípios: scripts/overture_brasil.py.
