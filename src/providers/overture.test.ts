import { afterEach, describe, expect, it, vi } from 'vitest'
import { countByDistrict, overturePlaces, type CityPlaces } from './overture'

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
  it('conta parceiros por bairro, todos reais', () => {
    const m = countByDistrict(doc, ['salao'])
    expect(m.get('Rio Branco')).toBe(1)
    expect(m.get('Moinhos de Vento')).toBe(1)
  })

  it('devolve negócios reais do bairro, filtrados por segmento', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(doc), { headers: { 'content-type': 'application/json' } })))
    const list = await overturePlaces().findBusinesses({ kind: 'district', municipalityCode: POA, districtName: 'rio branco' }, ['salao'])
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: 'ovt:a', name: 'Salão Real', isDemo: false, districtName: 'Rio Branco', commercialChannel: 'Instagram @salaoreal' })
  })

})
