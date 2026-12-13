import { afterEach, describe, expect, it, vi } from 'vitest'
import { scenarios } from '../data/scenarios'
import { badgeLabel } from './googleAds'
import { countByDistrict, isSceneDistrict, overturePlaces, type CityPlaces } from './overture'

const POA = '4314902'
const doc: CityPlaces = {
  municipalityCode: POA,
  source: 'Overture Places 2026-11-18.0 (CDLA Permissive 2.0)',
  fetchedAt: '2026-12-13T05:10:00+00:00',
  places: [
    ['a', 'Salão Real', 'salao', -51.2, -30.03, 'Rio Branco', 'Instagram @salaoreal'],
    ['b', 'Academia Real', 'academia', -51.2, -30.03, 'Rio Branco', null],
    ['c', 'Salão do Moinhos', 'salao', -51.203, -30.026, 'Moinhos de Vento', 'salao.com.br'],
  ],
}

afterEach(() => vi.unstubAllGlobals())

describe('locais do Overture', () => {
  it('o bairro da cena continua fictício; os outros são reais', () => {
    expect(isSceneDistrict(scenarios.msa, POA, 'Moinhos de Vento')).toBe(true)
    expect(isSceneDistrict(scenarios.msa, POA, 'Rio Branco')).toBe(false)
  })

  it('contagem por bairro ignora o bairro da cena', () => {
    const m = countByDistrict(doc, ['salao'], scenarios.msa)
    expect(m.get('Rio Branco')).toBe(1)
    expect(m.has('Moinhos de Vento')).toBe(false)
  })

  it('devolve negócios reais do bairro, filtrados por segmento', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(doc), { headers: { 'content-type': 'application/json' } })))
    const list = await overturePlaces().findBusinesses({ kind: 'district', municipalityCode: POA, districtName: 'rio branco' }, ['salao'])
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: 'ovt:a', name: 'Salão Real', isDemo: false, districtName: 'Rio Branco', commercialChannel: 'Instagram @salaoreal' })
  })

  it('o selo só diz "reais" para o que é real', () => {
    expect(badgeLabel(false, 'fictional')).toBe('Demonstração · dados fictícios')
    expect(badgeLabel(true, 'fictional')).toBe('Buscas reais · locais e clientes fictícios')
    expect(badgeLabel(true, 'none')).toBe('Buscas reais · clientes fictícios')
    expect(badgeLabel(true, 'real')).toBe('Buscas e locais reais · clientes fictícios')
    expect(badgeLabel(false, 'real')).toBe('Locais reais · buscas e clientes fictícios')
  })
})
