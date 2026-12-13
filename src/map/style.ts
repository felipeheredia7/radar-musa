import type { StyleSpecification, ExpressionSpecification } from 'maplibre-gl'
import { color } from '../theme/tokens'

// Estilo cartográfico preto e ouro do Radar Musa.
// Fonte vetorial: OpenFreeMap (esquema OpenMapTiles, dados © colaboradores do OpenStreetMap).
// Para a gravação offline, troque TILE_URL por um arquivo PMTiles local (fase de QA).
// ?mapa=offline simula a queda do servidor de mapas (teste de resiliência para a apresentação).
const OFFLINE_TEST = new URLSearchParams(location.search).get('mapa') === 'offline'
export const TILE_URL = OFFLINE_TEST ? 'https://offline.invalid/planet' : 'https://tiles.openfreemap.org/planet'
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'

const ivory = (a: number) => `rgba(255, 247, 238, ${a})`
const gold = (a: number) => `rgba(229, 182, 88, ${a})`

const zoomLine = (stops: [number, number][]): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.6], ['zoom'], ...stops.flat()] as ExpressionSpecification

const name: ExpressionSpecification = ['coalesce', ['get', 'name:pt'], ['get', 'name:latin'], ['get', 'name']]

export function radarStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Radar Musa · Obsidiana',
    projection: { type: 'globe' },
    glyphs: GLYPHS_URL,
    sky: {
      'sky-color': color.obsidian,
      'horizon-color': color.wine,
      'fog-color': color.obsidian,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.4,
      'fog-ground-blend': 0.9,
      // A atmosfera nativa do MapLibre é azul e fixa; o halo dourado é desenhado em GlobeLight.
      'atmosphere-blend': 0,
    },
    light: { anchor: 'map', position: [1.4, 210, 40], color: color.champagne, intensity: 0.35 },
    sources: {
      omt: {
        type: 'vector',
        url: TILE_URL,
        attribution:
          '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores do OpenStreetMap</a>',
      },
    },
    layers: [
      // Terra em grafite quente; o oceano fica em obsidiana.
      { id: 'land', type: 'background', paint: { 'background-color': color.graphite } },
      {
        id: 'water',
        type: 'fill',
        source: 'omt',
        'source-layer': 'water',
        paint: { 'fill-color': color.obsidian },
      },
      {
        id: 'landuse-urban',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landuse',
        minzoom: 9,
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'retail', 'industrial']]],
        paint: { 'fill-color': '#1e191a', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 12, 1] },
      },
      {
        id: 'park',
        type: 'fill',
        source: 'omt',
        'source-layer': 'park',
        minzoom: 10,
        paint: { 'fill-color': '#1b1918', 'fill-opacity': 0.9 },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        minzoom: 9,
        paint: { 'line-color': color.obsidian, 'line-width': 1.2 },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'omt',
        'source-layer': 'building',
        minzoom: 14,
        paint: {
          'fill-color': '#231d1e',
          'fill-outline-color': '#2c2425',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1],
        },
      },
      // Ruas: grafite claro; vias principais com leve tom de ouro.
      {
        id: 'road-minor',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 12,
        filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'street', 'tertiary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#2e2627', 'line-width': zoomLine([[12, 0.4], [16, 5], [19, 16]]) },
      },
      {
        id: 'road-major',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 6,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['interpolate', ['linear'], ['zoom'], 6, gold(0.18), 13, '#4a3b2c'],
          'line-width': zoomLine([[6, 0.4], [12, 1.6], [16, 8], [19, 22]]),
        },
      },
      // Fronteiras em ouro discreto: dão o desenho do globo.
      {
        id: 'boundary-state',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        minzoom: 3,
        filter: ['==', ['get', 'admin_level'], 4],
        paint: { 'line-color': gold(0.16), 'line-width': 0.6, 'line-dasharray': [2, 2] },
      },
      {
        id: 'boundary-country',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': gold(0.42),
          'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 6, 1.2],
        },
      },
      // Rótulos em marfim, com hierarquia pela opacidade.
      {
        id: 'label-road',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'transportation_name',
        minzoom: 15,
        layout: {
          'symbol-placement': 'line',
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
        },
        paint: { 'text-color': ivory(0.42), 'text-halo-color': color.graphite, 'text-halo-width': 1.2 },
      },
      {
        id: 'label-neighbourhood',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        minzoom: 12,
        filter: ['in', ['get', 'class'], ['literal', ['suburb', 'neighbourhood', 'quarter']]],
        layout: {
          'text-field': ['upcase', name],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-letter-spacing': 0.12,
        },
        paint: { 'text-color': ivory(0.5), 'text-halo-color': color.graphite, 'text-halo-width': 1.2 },
      },
      {
        id: 'label-city',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        minzoom: 4,
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
        layout: {
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 10, 15],
        },
        paint: { 'text-color': ivory(0.68), 'text-halo-color': color.obsidian, 'text-halo-width': 1.4 },
      },
      {
        id: 'label-country',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        maxzoom: 6,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': ['upcase', name],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1, 9, 5, 13],
          'text-letter-spacing': 0.2,
        },
        paint: { 'text-color': ivory(0.38), 'text-halo-color': color.obsidian, 'text-halo-width': 1 },
      },
    ],
  }
}
