import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { msaScenario, v1Scenario } from '../data/scenarios'
import { DEMO_ACCOUNT, historyEvents } from '../data/scenarios/history'

const DEMO_TODAY = '2026-12-10'
import { analyzeCity } from './analysis'
import { emptyStore, monthTotal, previewCsv, publish } from './csvImport'
import { completeDaysWindow } from './dates'
import { addEvent, addEvents, customerAreas, emptyLog, funnel, partnerResult, UNKNOWN_REGION, type OperationEvent } from './events'
import { fmtInt, fmtTrend } from './format'
import { intensity, sumGroupAverages, trendPct, zipMonths } from './metrics'
import { partnerCountByProduct, rankCandidates } from './partners'
import { rankProducts } from './ranking'
import { suppressCells } from './suppression'

const POA = '4314902'
const CXS = '4305108'
const GRA = '4309100'
const BS = 'VEL-BS-DGI'
const GL = 'VEL-GL-DOM'
const CR = 'VEL-CR-GUM'

it('preserva o histórico anterior e ignora pedidos e chaves repetidos no mesmo lote', () => {
  const sale: OperationEvent = { key: 'a', stage: 'order_paid', accountId: 'loja1', at: '2026-12-01T13:30:00Z', productId: BS, externalOrderId: '101' }
  const before = addEvents(emptyLog(), [sale])
  const next = addEvents(before, [sale, { ...sale, key: 'b' }, { ...sale, key: 'c', accountId: 'loja2' }, { ...sale, key: 'd', accountId: 'loja2' }])
  expect([...before.byKey.keys()]).toEqual(['a'])
  expect(before.orderIndex.size).toBe(1)
  expect([...next.byKey.keys()]).toEqual(['a', 'c'])
  expect(next.orderIndex.size).toBe(2)
  expect(addEvents(next, [sale])).toBe(next)
  expect(addEvent(next, { ...sale, key: 'b' }).event).toBe(sale)
})

describe('Cenário MSA · seção 7', () => {
  it('líderes: Body Splash em Porto Alegre, Creatina Gummy em Caxias, Gloss em Gramado', () => {
    expect(analyzeCity(msaScenario, POA)!.ranking.leaderId).toBe(BS)
    expect(analyzeCity(msaScenario, CXS)!.ranking.leaderId).toBe(CR)
    expect(analyzeCity(msaScenario, GRA)!.ranking.leaderId).toBe(GL)
  })

  it('totais mensais das 13 linhas do catálogo: 14.170, 5.560 e 1.280', () => {
    expect(analyzeCity(msaScenario, POA)!.total).toBe(14170)
    expect(analyzeCity(msaScenario, CXS)!.total).toBe(5560)
    expect(analyzeCity(msaScenario, GRA)!.total).toBe(1280)
  })

  it('série do Body Splash em Porto Alegre: total anual 28.800 e média 2.400', () => {
    const series = msaScenario.metrics.find((m) => m.cityCode === POA && m.productId === BS)!.series!
    expect(series.reduce((a, b) => a + b, 0)).toBe(28800)
    const a = analyzeCity(msaScenario, POA)!.products.find((p) => p.productId === BS)!
    expect(a.monthlyAverage).toBe(2400)
    expect(a.method).toBe('series_average')
    expect(fmtTrend(a.trend)).toBe('+23,6%')
  })

  it('sem série, só a média aparece e a tendência fica em aberto', () => {
    const gloss = analyzeCity(msaScenario, POA)!.products.find((p) => p.productId === GL)!
    expect(gloss.series).toBeNull()
    expect(gloss.trend).toBeNull()
    expect(gloss.monthlyAverage).toBe(1750)
  })

  it('ordem completa de Porto Alegre e intensidade com a população fictícia', () => {
    const a = analyzeCity(msaScenario, POA)!
    expect(a.ranking.ranked.map((r) => r.productId)).toEqual([
      BS, GL, 'VEL-CG-GYM', 'VEL-VB-DRK', 'VEL-HH-CAP', CR,
      'VEL-VB-CAP', 'VEL-CL-GLW', 'VEL-SK-FIT', 'VEL-CZ-INT', 'VEL-VP-PSB', 'VEL-CM-GEL', 'VEL-QM-BEB',
    ])
    expect(a.ranking.noReading).toHaveLength(0)
    expect(a.ranking.recommendation).toBe('highlight')
    // 1.000 × 2.400 / 1.330.000 ≈ 1,8 buscas por mil habitantes
    expect(a.products[0].intensity).toBeCloseTo(1.8045, 3)
  })
})

describe('Catálogo Velmora · produtos padrão', () => {
  it('o cenário MSA usa só as 13 linhas do catálogo, cada uma com foto, termos e variações', () => {
    expect(msaScenario.products).toHaveLength(13)
    const skus = msaScenario.products.flatMap((p) => p.catalog!.variants.map((v) => v.catalogId))
    expect(skus).toHaveLength(18)
    expect(new Set(skus).size).toBe(18)
    for (const p of msaScenario.products) {
      expect(p.image).toMatch(/^products\/.+\.webp$/)
      expect(p.catalog!.keywords.length).toBeGreaterThan(0)
      expect(p.partnerSegments.length).toBeGreaterThan(0)
    }
  })

  it('toda linha tem leitura nas três cidades e toda métrica aponta para um produto do catálogo', () => {
    const ids = new Set(msaScenario.products.map((p) => p.id))
    expect(msaScenario.metrics.every((m) => ids.has(m.productId))).toBe(true)
    for (const c of msaScenario.cities) {
      expect(analyzeCity(msaScenario, c.code)!.ranking.noReading).toHaveLength(0)
    }
    const scene = msaScenario.scene!
    expect(scene.businesses.flatMap((b) => b.compatibleProducts).every((id) => ids.has(id))).toBe(true)
    expect(scene.history.every((h) => ids.has(h.productId))).toBe(true)
  })
})

describe('Referência v1 · conferência do copywriter', () => {
  it('líderes P01, P02 e P03', () => {
    expect(analyzeCity(v1Scenario, POA)!.ranking.leaderId).toBe('P01')
    expect(analyzeCity(v1Scenario, CXS)!.ranking.leaderId).toBe('P02')
    expect(analyzeCity(v1Scenario, GRA)!.ranking.leaderId).toBe('P03')
  })

  it('totais 18.400, 7.300 e 1.030', () => {
    expect(analyzeCity(v1Scenario, POA)!.total).toBe(18400)
    expect(analyzeCity(v1Scenario, CXS)!.total).toBe(7300)
    expect(analyzeCity(v1Scenario, GRA)!.total).toBe(1030)
  })

  it('P01 em Porto Alegre: média 8.400 e tendência +22,8%', () => {
    const p01 = analyzeCity(v1Scenario, POA)!.products.find((p) => p.productId === 'P01')!
    expect(p01.monthlyAverage).toBe(8400)
    expect(fmtInt(p01.monthlyAverage)).toBe('8.400')
    expect(fmtTrend(p01.trend)).toBe('+22,8%')
  })

  it('cenários não se misturam', () => {
    const msaIds = new Set(msaScenario.products.map((p) => p.id))
    expect(v1Scenario.products.some((p) => msaIds.has(p.id))).toBe(false)
    expect(v1Scenario.scene).toBeUndefined()
  })
})

describe('Importação de CSV', () => {
  const csv = readFileSync(new URL('../data/fixtures/v1-poa-p01-2026-11.csv', import.meta.url), 'utf8')

  it('importar o mesmo CSV duas vezes mantém 11.300 em novembro', () => {
    let store = emptyStore()
    const first = publish(store, previewCsv(csv, 'v1-a'))
    expect(first.ok).toBe(true)
    store = first.store
    expect(monthTotal(store, 'DEMO_POA', 'P01', '2026-11')).toBe(11300)
    const second = publish(store, previewCsv(csv, 'v1-b'))
    expect(second.ok).toBe(true)
    expect(monthTotal(second.store, 'DEMO_POA', 'P01', '2026-11')).toBe(11300)
    expect(second.store.rows.size).toBe(5)
  })

  it('rejeita linhas inválidas com motivo e mantém a versão anterior', () => {
    const good = publish(emptyStore(), previewCsv(csv, 'ok')).store
    const bad = csv.trimEnd() + '\n431490,DEMO_POA,P01,x,DEMO_G09,2026-13,-4,available,synthetic,talvez'
    const preview = previewCsv(bad, 'ruim')
    expect(preview.rejected).toHaveLength(1)
    expect(preview.rejected[0].line).toBe(7)
    expect(preview.rejected[0].reasons.length).toBeGreaterThanOrEqual(4)
    const res = publish(good, preview)
    expect(res.ok).toBe(false)
    expect(res.store).toBe(good)
    expect(monthTotal(res.store, 'DEMO_POA', 'P01', '2026-11')).toBe(11300)
  })

  it('linha repetida no mesmo arquivo é rejeitada', () => {
    const lines = csv.trim().split('\n')
    const preview = previewCsv([...lines, lines[1]].join('\n'), 'dup')
    expect(preview.rejected).toHaveLength(1)
    expect(preview.rejected[0].reasons[0]).toMatch(/Repete a linha 2/)
  })

  it('grupo compartilhado entra uma vez na soma', () => {
    expect(
      sumGroupAverages([
        { canonicalGroupId: 'G1', average: 100 },
        { canonicalGroupId: 'G1', average: 100 },
        { canonicalGroupId: 'G2', average: 50 },
      ]),
    ).toBe(150)
  })
})

describe('Regras dos indicadores', () => {
  it('tendência exige seis meses consecutivos e base positiva', () => {
    const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
    expect(trendPct(zipMonths(months, [1, 1, 1, 2, 2, 2]))).toBeCloseTo(100)
    expect(trendPct(zipMonths(months.slice(1), [1, 1, 2, 2, 2]))).toBeNull()
    expect(trendPct(zipMonths(months, [1, 1, null, 2, 2, 2]))).toBeNull()
    expect(trendPct(zipMonths(months, [0, 0, 0, 2, 2, 2]))).toBeNull()
    const gap = ['2026-04', '2026-05', '2026-06', '2026-08', '2026-09', '2026-10']
    expect(trendPct(zipMonths(gap, [1, 1, 1, 2, 2, 2]))).toBeNull()
  })

  it('intensidade sem população válida fica nula', () => {
    expect(intensity(100, 0)).toBeNull()
    expect(intensity(null, 1000)).toBeNull()
  })

  it('volumes todos nulos ou zerados deixam a recomendação em aberto', () => {
    const r = rankProducts([
      { productId: 'A', monthlyAverage: 0, trend: null, coverage: 1 },
      { productId: 'B', monthlyAverage: null, trend: null, coverage: 0 },
    ])
    expect(r.leaderId).toBeNull()
    expect(r.recommendation).toBe('open')
    expect(r.noReading.map((x) => x.productId)).toEqual(['B'])
  })

  it('desempate por tendência e depois por SKU; faixas sobrepostas marcam empate técnico', () => {
    const r = rankProducts([
      { productId: 'B', monthlyAverage: 100, trend: 5, coverage: 1 },
      { productId: 'A', monthlyAverage: 100, trend: 5, coverage: 1 },
      { productId: 'C', monthlyAverage: 100, trend: 9, coverage: 1 },
    ])
    expect(r.ranked.map((x) => x.productId)).toEqual(['C', 'A', 'B'])
    const t = rankProducts([
      { productId: 'X', monthlyAverage: null, range: [1000, 10000], trend: null, coverage: 1 },
      { productId: 'Y', monthlyAverage: null, range: [100, 1000], trend: null, coverage: 1 },
    ])
    expect(t.ranked[0].technicalTie).toBe(true)
    expect(t.recommendation).toBe('show')
  })

  it('cobertura abaixo de 70% não destaca a recomendação', () => {
    const r = rankProducts([{ productId: 'A', monthlyAverage: 500, trend: null, coverage: 0.5 }])
    expect(r.recommendation).toBe('show')
  })
})

describe('Parceiros da cena · troca de produto', () => {
  const businesses = msaScenario.scene!.businesses
  const product = (id: string) => msaScenario.products.find((p) => p.id === id)!

  it('Body Splash tem 3 parceiros e Creatina Gummy tem 2 em Moinhos de Vento', () => {
    const counts = partnerCountByProduct(msaScenario.products, businesses)
    expect(counts[BS]).toBe(3)
    expect(counts[CR]).toBe(2)
    expect(counts[GL]).toBe(2)
    expect(rankCandidates(product(BS), businesses).map((c) => c.business.name)).toEqual([
      'Studio Aurora',
      'Esmalteria Íris',
      'Casa Violeta',
    ])
    expect(rankCandidates(product(CR), businesses).map((c) => c.business.name)).toEqual(['Movimento Sete', 'Forma Sul'])
  })

  it('sem canal comercial, a ação vira "Planejar visita"', () => {
    const casa = rankCandidates(product(BS), businesses).find((c) => c.business.id === 'DEMO-C')!
    expect(casa.action).toBe('visit')
  })

  it('recusa, parceria ativa e reserva de outra aluna saem da fila', () => {
    const list = rankCandidates(product(BS), businesses, {
      status: { 'DEMO-A': 'recusou', 'DEMO-B': 'ativo' },
      reservedByOthers: new Set(['DEMO-C']),
    })
    expect(list).toHaveLength(0)
  })

  it('com ponto de saída, distância desempata dentro da mesma prioridade', () => {
    const list = rankCandidates(product(CR), businesses, { origin: [-51.2012, -30.0234] })
    expect(list[0].business.name).toBe('Movimento Sete') // academia tem prioridade 1 mesmo mais longe
    expect(list[1].distance).toBeLessThan(1)
  })
})

describe('Clientes por bairro · histórico fictício', () => {
  const window = completeDaysWindow(DEMO_TODAY, 30)
  const scope = { accountId: DEMO_ACCOUNT, window }
  const log = addEvents(emptyLog(), historyEvents(msaScenario, DEMO_TODAY))

  it('reproduz a tabela da seção 7 com pessoas distintas', () => {
    const cells = customerAreas(log, scope)
    const get = (d: string, p: string) => cells.find((c) => c.district === d && c.productId === p)!
    expect(get('Moinhos de Vento', BS)).toMatchObject({ interested: 17, buyers: 8 })
    expect(get('Moinhos de Vento', GL)).toMatchObject({ interested: 11, buyers: 5 })
    expect(get('Rio Branco', BS)).toMatchObject({ interested: 13, buyers: 6 })
    expect(get('Rio Branco', GL)).toMatchObject({ interested: 7, buyers: 3 })
  })

  it('a célula de três compradoras fica suprimida', () => {
    const shown = suppressCells(customerAreas(log, scope))
    const rbGloss = shown.find((c) => c.district === 'Rio Branco' && c.productId === GL)!
    expect(rbGloss.buyers).toBeNull()
    expect(rbGloss.orders).toBeNull()
    expect(rbGloss.interested).toBe(7)
    const mvBs = shown.find((c) => c.district === 'Moinhos de Vento' && c.productId === BS)!
    expect(mvBs.buyers).toBe(8)
  })

  it('com totais visíveis, a supressão complementar impede a dedução por subtração', () => {
    const shown = suppressCells(customerAreas(log, scope), { totalsVisible: true })
    const rb = shown.filter((c) => c.district === 'Rio Branco')
    expect(rb.every((c) => c.buyers == null)).toBe(true)
  })

  it('outra conta não enxerga a carteira da demo', () => {
    expect(customerAreas(log, { accountId: 'outra-aluna', window })).toHaveLength(0)
  })

  it('o histórico não cresce com o tempo: uma janela depois da cena não inventa vendas', () => {
    const later = completeDaysWindow('2027-03-01', 30)
    expect(customerAreas(log, { accountId: DEMO_ACCOUNT, window: later })).toHaveLength(0)
  })
})

describe('Eventos · seção 11', () => {
  const window = { from: '2026-12-01', to: '2026-12-31' }
  const scope = { accountId: 'a1', window }
  const base = { accountId: 'a1', productId: BS, partnerId: 'DEMO-A', campaignId: 'c1' }
  const ev = (o: Partial<OperationEvent> & Pick<OperationEvent, 'key' | 'stage'>): OperationEvent => ({
    ...base,
    at: '2026-12-05T10:00:00-03:00',
    ...o,
  })

  it('um clique isolado altera apenas o contador de cliques', () => {
    const log = addEvent(emptyLog(), ev({ key: 'k1', stage: 'click' })).log
    expect(funnel(log, scope)).toEqual({ views: 0, clicks: 1, conversations: 0, paidOrders: 0 })
  })

  it('mesma chave devolve o registro original', () => {
    const first = addEvent(emptyLog(), ev({ key: 'k1', stage: 'click' }))
    const again = addEvent(first.log, ev({ key: 'k1', stage: 'click', at: '2026-12-06T10:00:00-03:00' }))
    expect(again.created).toBe(false)
    expect(again.event.at).toBe('2026-12-05T10:00:00-03:00')
  })

  it('reprocessar um pedido mantém uma venda', () => {
    let log = emptyLog()
    log = addEvent(log, ev({ key: 'o1', stage: 'order_paid', customerId: 'c1', externalOrderId: 'P-1', orderOrigin: 'manual' })).log
    log = addEvent(log, ev({ key: 'o1-retry', stage: 'order_paid', customerId: 'c1', externalOrderId: 'P-1', orderOrigin: 'manual' })).log
    expect(funnel(log, scope).paidOrders).toBe(1)
  })

  it('estorno integral atualiza o relatório', () => {
    let log = emptyLog()
    log = addEvent(log, ev({ key: 'o1', stage: 'order_paid', customerId: 'c1', externalOrderId: 'P-1' })).log
    log = addEvent(log, ev({ key: 'r1', stage: 'order_refunded', customerId: 'c1', externalOrderId: 'P-1', refundFull: true })).log
    expect(funnel(log, scope).paidOrders).toBe(0)
  })

  it('compradora com dois pedidos conta uma vez na camada de pessoas', () => {
    let log = emptyLog()
    log = addEvent(log, ev({ key: 'o1', stage: 'order_paid', customerId: 'c1', externalOrderId: 'P-1', district: 'Moinhos de Vento' })).log
    log = addEvent(log, ev({ key: 'o2', stage: 'order_paid', customerId: 'c1', externalOrderId: 'P-2', district: 'Moinhos de Vento' })).log
    const [cell] = customerAreas(log, scope)
    expect(cell.buyers).toBe(1)
    expect(cell.interested).toBe(1)
    expect(cell.orders).toBe(2)
  })

  it('sem bairro válido, o evento vai para "Região não informada"', () => {
    const log = addEvent(emptyLog(), ev({ key: 'c1', stage: 'conversation', customerId: 'x', district: '  ' })).log
    expect(customerAreas(log, scope)[0].district).toBe(UNKNOWN_REGION)
  })

  it('conversão do parceiro: traço com denominador zero, e coorte de conversas', () => {
    expect(partnerResult(emptyLog(), scope, 'DEMO-A').conversion).toBeNull()
    let log = emptyLog()
    log = addEvent(log, ev({ key: 'c1', stage: 'conversation', customerId: 'm1' })).log
    log = addEvent(log, ev({ key: 'c2', stage: 'conversation', customerId: 'm2' })).log
    log = addEvent(log, ev({ key: 'o1', stage: 'order_paid', customerId: 'm1', externalOrderId: 'P-9' })).log
    expect(partnerResult(log, scope, 'DEMO-A')).toEqual({ conversations: 2, paidOrders: 1, conversion: 0.5 })
  })

  it('prévia de teste fica fora das métricas', () => {
    const log = addEvent(emptyLog(), ev({ key: 'p1', stage: 'click', isPreview: true })).log
    expect(funnel(log, scope).clicks).toBe(0)
  })
})

describe('Rodapé da cena · seção 1', () => {
  it('os três produtos do roteiro são os primeiros; o ranking completo não muda', () => {
    expect(msaScenario.featured).toEqual(['VEL-BS-DGI', 'VEL-GL-DOM', 'VEL-CR-GUM'])
    const a = analyzeCity(msaScenario, '4314902')!
    const ranked = a.ranking.ranked.map((r) => r.productId)
    expect(ranked.indexOf('VEL-CR-GUM')).toBeGreaterThan(2) // no ranking real ela segue atrás de outras linhas
    const featured = msaScenario.featured!
    const order = [...ranked.filter((id) => featured.includes(id)), ...ranked.filter((id) => !featured.includes(id))]
    expect(order.slice(0, 3)).toEqual(['VEL-BS-DGI', 'VEL-GL-DOM', 'VEL-CR-GUM'])
  })
})
