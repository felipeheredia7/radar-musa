import { describe, expect, it } from 'vitest'
import { msaScenario } from '../data/scenarios'
import { approachText, buildCampaign, campaignRef, campaignToken, customerMessage, offerLine, offerUrl } from './campaign'
import { addEvent, emptyLog, funnel } from './events'

const product = (id: string) => msaScenario.products.find((p) => p.id === id)!
const aurora = msaScenario.scene!.businesses.find((b) => b.id === 'DEMO-A')!
const BS = product('VEL-BS-DGI')

describe('Campanha · seção 5', () => {
  const c = buildCampaign({
    accountId: 'demo-camila',
    partner: aurora,
    product: BS,
    saleMode: 'estoque',
    refOverride: msaScenario.scene!.refs!['DEMO-A|VEL-BS-DGI'],
    now: '2026-12-10T10:00:00-03:00',
  })

  it('referência da cena é AU7K e a mensagem da cliente identifica a origem', () => {
    expect(c.ref).toBe('AU7K')
    expect(customerMessage(BS, aurora, c.ref)).toBe('Oi! Vi o Body Splash pelo Studio Aurora. Queria saber o valor. Ref. AU7K')
  })

  it('tokens opacos, estáveis e diferentes para Status e balcão', () => {
    expect(c.tokens.status).toMatch(/^[a-z2-9]{10}$/)
    expect(c.tokens.status).not.toBe(c.tokens.balcao)
    expect(campaignToken(c.id, 'status')).toBe(c.tokens.status)
    expect(c.tokens.status).not.toContain('aurora')
    expect(offerUrl('http://localhost:5173/', c.tokens.status)).toBe(`http://localhost:5173/p/${c.tokens.status}`)
  })

  it('referência gerada usa duas letras do parceiro', () => {
    expect(campaignRef('Casa Violeta', 'x')).toMatch(/^VI[A-Z2-9]{2}$/)
    expect(campaignRef('Movimento Sete', 'y')).toMatch(/^SE[A-Z2-9]{2}$/)
  })

  it('abordagem do documento para o Studio Aurora, adaptada à modalidade', () => {
    expect(approachText('Camila', BS, aurora, 'estoque')).toBe(
      'Oi, sou a Camila, aqui da região. Pensei em montar uma arte do Body Splash com o nome do Studio Aurora pra vocês divulgarem no Status. Eu respondo às clientes e combino as entregas. Posso te mostrar uma prévia?',
    )
    expect(approachText('Camila', BS, aurora, 'afiliada')).toContain('envio o link de compra')
  })

  it('"pronta entrega" só com estoque na área; afiliada orienta consultar prazo', () => {
    expect(offerLine(BS, 'estoque', 6).availability).toBe('Pronta entrega na região')
    expect(offerLine(BS, 'estoque', 0).availability).toBe('Consulte disponibilidade')
    expect(offerLine(BS, 'afiliada', 6).availability).toBe('Consulte o prazo de envio')
  })

  it('prévia de teste fica fora das métricas; clique isolado só altera cliques', () => {
    const scope = { accountId: 'demo-camila', window: { from: '2026-12-01', to: '2026-12-31' } }
    const base = { accountId: 'demo-camila', productId: BS.id, campaignId: c.id, partnerId: 'DEMO-A', at: '2026-12-10T11:00:00-03:00' }
    let log = addEvent(emptyLog(), { ...base, key: 'v1', stage: 'view', isPreview: true }).log
    log = addEvent(log, { ...base, key: 'c1', stage: 'click' }).log
    expect(funnel(log, scope, { campaignId: c.id })).toEqual({ views: 0, clicks: 1, conversations: 0, paidOrders: 0 })
  })
})
