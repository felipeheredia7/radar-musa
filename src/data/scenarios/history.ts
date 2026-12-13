import type { Scenario } from './types'
import type { OperationEvent } from '../../engine/events'
import { addDays } from '../../engine/dates'

// Gera, de forma determinística, os eventos do histórico fictício da cena (seção 7).
// Cada célula vira N interessadas distintas; as primeiras B delas compram uma vez.
// O mapa nunca acrescenta vendas com o passar do tempo: isto roda uma vez, com datas fixas.

export const DEMO_ACCOUNT = 'demo-camila'
/** Data de hoje no fuso de Brasília, no formato AAAA-MM-DD. */
export function todayInBrazil(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** "Hoje" do app: a data real. O histórico fictício da cena é gerado relativo a ela. */
export const DEMO_TODAY = todayInBrazil()

export function historyEvents(scenario: Scenario, today = DEMO_TODAY): OperationEvent[] {
  const scene = scenario.scene
  if (!scene) return []
  const from = addDays(today, -scene.historyDays)
  const out: OperationEvent[] = []

  scene.history.forEach((row, r) => {
    const slug = `${row.district}-${row.productId}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    for (let i = 0; i < row.interested; i++) {
      const customerId = `hist-${slug}-${String(i + 1).padStart(2, '0')}`
      const convDay = addDays(from, (i * 5 + r * 3) % 26) // dentro dos 30 dias completos
      const campaignId = `hist-campanha-${(i + r) % 3}`
      out.push({
        key: `hist:conv:${customerId}`,
        accountId: DEMO_ACCOUNT,
        stage: 'conversation',
        at: `${convDay}T14:00:00-03:00`,
        productId: row.productId,
        campaignId,
        customerId,
        district: row.district,
      })
      if (i < row.buyers) {
        out.push({
          key: `hist:order:${customerId}`,
          accountId: DEMO_ACCOUNT,
          stage: 'order_paid',
          at: `${addDays(convDay, 2)}T18:30:00-03:00`,
          productId: row.productId,
          campaignId,
          customerId,
          district: row.district,
          orderOrigin: 'manual',
          externalOrderId: `H-${slug}-${i + 1}`,
        })
      }
    }
  })
  return out
}
