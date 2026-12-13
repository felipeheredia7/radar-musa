import { describe, expect, it } from 'vitest'
import { msaScenario } from '../data/scenarios'
// Data fixa: os testes não dependem do dia em que rodam.
const DEMO_TODAY = '2026-12-10'
import { buildToday, countWord, distanceLabel, nextAction, sinceLabel, type CustomerRequest, type TodayInput } from './today'

const BS = msaScenario.products.find((p) => p.id === 'VEL-BS-DGI')!
const scene = msaScenario.scene!.businesses

const req = (id: string, at: string, status: CustomerRequest['status'] = 'aguardando'): CustomerRequest => ({
  id,
  customerId: `cli-${id}`,
  productId: 'VEL-GL-DOM',
  district: 'Moinhos de Vento',
  note: 'Perguntou o valor',
  receivedAt: at,
  status,
})

const base = (over: Partial<TodayInput> = {}): TodayInput => ({
  today: DEMO_TODAY,
  requests: [],
  partners: {},
  campaigns: [],
  kitDelivered: {},
  directory: scene,
  areaBusinesses: scene,
  product: BS,
  products: msaScenario.products,
  ...over,
})

describe('Fila Hoje · seções 2 e 5', () => {
  it('ordem: clientes aguardando → retornos de hoje → Story de parceria aceita → novos locais', () => {
    const tasks = buildToday(
      base({
        requests: [req('b', `${DEMO_TODAY}T09:00:00-03:00`), req('a', '2026-12-09T20:00:00-03:00'), req('x', '2026-12-08T10:00:00-03:00', 'atendida')],
        partners: {
          'DEMO-C': { status: 'retorno', followUp: DEMO_TODAY, followUpNote: 'A gerente pediu uma proposta na sexta' },
          'DEMO-A': { status: 'ativo' },
        },
        campaigns: [{ id: 'c1', partnerId: 'DEMO-A', productId: BS.id, status: 'ativa' }],
      }),
    )
    expect(tasks.map((t) => t.kind)).toEqual(['request', 'request', 'followup', 'kit', 'suggestion'])
    expect(tasks[0].id).toBe('req:a') // a mais antiga primeiro; atendidas saem
    expect(tasks[0].reason).toContain('aguardando desde ontem')
    expect(tasks[2].title).toBe('Retomar hoje · A gerente pediu uma proposta na sexta')
    expect(tasks[3].title).toBe('Preparar Story · Parceria aceita')
    // Studio Aurora (ativo) e Casa Violeta (retorno) saem das sugestões; sobra a Esmalteria Íris.
    expect(tasks[4]).toMatchObject({ kind: 'suggestion', businessId: 'DEMO-B' })
  })

  it('retorno futuro e recusa ficam fora; adiado volta no dia combinado', () => {
    const partners = {
      'DEMO-B': { status: 'retorno' as const, followUp: '2026-12-11', followUpNote: 'Ligar à tarde' },
      'DEMO-C': { status: 'recusou' as const },
    }
    const hoje = buildToday(base({ partners }))
    expect(hoje.some((t) => 'businessId' in t && (t.businessId === 'DEMO-B' || t.businessId === 'DEMO-C'))).toBe(false)
    const amanha = buildToday(base({ partners, today: '2026-12-11' }))
    expect(amanha[0]).toMatchObject({ kind: 'followup', businessId: 'DEMO-B', title: 'Retomar hoje · Ligar à tarde' })
    const depois = buildToday(base({ partners, today: '2026-12-12' }))
    expect(depois[0]).toMatchObject({ kind: 'followup', overdue: true, title: 'Retomar · combinado para 11/12 · Ligar à tarde' })
  })

  it('Story baixado tira a tarefa do kit; campanha pausada também', () => {
    const partners = { 'DEMO-A': { status: 'ativo' as const } }
    const campaigns = [{ id: 'c1', partnerId: 'DEMO-A', productId: BS.id, status: 'ativa' as const }]
    expect(buildToday(base({ partners, campaigns, kitDelivered: { c1: 'x' } })).some((t) => t.kind === 'kit')).toBe(false)
    expect(buildToday(base({ partners, campaigns: [{ ...campaigns[0], status: 'pausada' }] })).some((t) => t.kind === 'kit')).toBe(false)
  })

  it('sugestões seguem a prioridade da categoria; sem canal vira visita; distância do ponto de saída', () => {
    const tasks = buildToday(base({ origin: [-51.2031, -30.0262] })).filter((t) => t.kind === 'suggestion')
    expect(tasks.map((t) => t.businessId)).toEqual(['DEMO-A', 'DEMO-B', 'DEMO-C'])
    expect(tasks[0].title).toMatch(/^Conhecer salão · \d+ m do ponto de saída$/)
    expect(tasks[2]).toMatchObject({ action: 'visit' })
    expect(tasks[2].title.startsWith('Visitar estúdio de beleza')).toBe(true)
  })

  it('rótulos de tempo e distância', () => {
    expect(sinceLabel(`${DEMO_TODAY}T09:15:00-03:00`, DEMO_TODAY)).toBe('chegou hoje às 09:15')
    expect(sinceLabel('2026-12-03T09:15:00-03:00', DEMO_TODAY)).toBe('aguardando desde 03/12')
    expect(distanceLabel(812)).toBe('800 m')
    expect(distanceLabel(1430)).toBe('1,4 km')
  })

  it('próxima ação usa só células protegidas: "Oito clientes compraram Body Splash em Moinhos de Vento."', () => {
    const cells = [
      { district: 'Moinhos de Vento', productId: BS.id, buyers: 8 },
      { district: 'Rio Branco', productId: BS.id, buyers: 6 },
      { district: 'Rio Branco', productId: 'VEL-GL-DOM', buyers: null },
    ]
    const a = nextAction(cells, { product: BS, segmentNoun: 'salões', remaining: 2 })!
    expect(a.text).toBe('Oito clientes compraram Body Splash em Moinhos de Vento.')
    expect(a.cta).toBe('Ver salões que ainda não abordei')
    expect(nextAction([cells[2]], { product: msaScenario.products.find((p) => p.id === 'VEL-GL-DOM')!, segmentNoun: 'x', remaining: 1 })).toBeNull()
    expect(countWord(21)).toBe('21')
  })
})
