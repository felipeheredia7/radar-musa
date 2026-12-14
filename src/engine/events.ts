import { inWindow, localDate } from './dates'

// Eventos da operação e contas por etapa (seções 5, 6 e 11).
// Cada etapa tem seu contador: um clique isolado só altera cliques.

export type Stage = 'view' | 'click' | 'conversation' | 'order_paid' | 'order_refunded'

export const UNKNOWN_REGION = 'Região não informada'

export interface OperationEvent {
  /** Chave de idempotência: o mesmo evento repetido devolve o registro original. */
  key: string
  accountId: string
  stage: Stage
  at: string // ISO
  productId: string
  campaignId?: string | null
  partnerId?: string | null
  channel?: 'status' | 'balcao' | null
  /** Identificador interno da cliente (nunca telefone ou nome). */
  customerId?: string | null
  /** Bairro informado no atendimento ou entrega confirmada. */
  district?: string | null
  /** Para pedidos: origem e ID externo. Pedido único por conta, origem e ID externo. */
  orderOrigin?: string | null
  externalOrderId?: string | null
  /** Estorno integral retira o pedido dos totais líquidos. */
  refundFull?: boolean
  /** Prévia de teste: fica fora das métricas de produção. */
  isPreview?: boolean
}

export interface EventLog {
  byKey: Map<string, OperationEvent>
  orderIndex: Map<string, string> // conta|origem|pedido → key do pedido pago
}

export const emptyLog = (): EventLog => ({ byKey: new Map(), orderIndex: new Map() })

const orderId = (e: OperationEvent) => `${e.accountId}|${e.orderOrigin ?? 'manual'}|${e.externalOrderId ?? e.key}`

export type AddResult = { log: EventLog; event: OperationEvent; created: boolean }

function existingEvent(log: EventLog, e: OperationEvent) {
  const existing = log.byKey.get(e.key)
  if (existing || e.stage !== 'order_paid') return existing
  const key = log.orderIndex.get(orderId(e))
  return key === undefined ? undefined : log.byKey.get(key)
}

/** Cada lote copia os índices uma só vez, inclusive ao abrir o histórico no celular. */
export function addEvents(log: EventLog, events: OperationEvent[]): EventLog {
  let result = log
  for (const e of events) {
    if (existingEvent(result, e)) continue
    if (result === log) result = { byKey: new Map(log.byKey), orderIndex: new Map(log.orderIndex) }
    result.byKey.set(e.key, e)
    if (e.stage === 'order_paid') result.orderIndex.set(orderId(e), e.key)
  }
  return result
}

/** Registra um evento. Repetir a mesma chave, ou o mesmo pedido pago, devolve o original. */
export function addEvent(log: EventLog, e: OperationEvent): AddResult {
  const next = addEvents(log, [e])
  if (next !== log) return { log: next, event: e, created: true }
  const event = existingEvent(log, e)!
  return { log, event, created: false }
}

interface Scope {
  accountId: string
  window: { from: string; to: string }
}

function scoped(log: EventLog, { accountId, window }: Scope): OperationEvent[] {
  return [...log.byKey.values()].filter(
    (e) => e.accountId === accountId && !e.isPreview && inWindow(localDate(e.at), window),
  )
}

/** Pedidos pagos líquidos: sem os que tiveram estorno integral. */
function netPaidOrders(events: OperationEvent[]): OperationEvent[] {
  const refunded = new Set(
    events.filter((e) => e.stage === 'order_refunded' && e.refundFull).map((e) => `${e.accountId}|${e.orderOrigin ?? 'manual'}|${e.externalOrderId}`),
  )
  return events.filter((e) => e.stage === 'order_paid' && !refunded.has(orderId(e)))
}

export interface AreaCell {
  district: string
  productId: string
  interested: number // pessoas distintas que conversaram sobre o produto
  buyers: number // pessoas distintas com pedido pago válido
  orders: number // pedidos pagos líquidos (contador independente)
}

/**
 * Camada de clientes por bairro: pessoas distintas por produto e etapa, só da carteira da conta.
 * Toda compradora conta também como interessada no mesmo produto.
 */
export function customerAreas(log: EventLog, scope: Scope): AreaCell[] {
  const events = scoped(log, scope)
  const cells = new Map<string, { district: string; productId: string; interested: Set<string>; buyers: Set<string>; orders: number }>()
  const cell = (district: string, productId: string) => {
    const k = `${district}|${productId}`
    let c = cells.get(k)
    if (!c) cells.set(k, (c = { district, productId, interested: new Set(), buyers: new Set(), orders: 0 }))
    return c
  }
  const regionOf = (e: OperationEvent) => e.district?.trim() || UNKNOWN_REGION

  for (const e of events) {
    if (e.stage === 'conversation' && e.customerId) cell(regionOf(e), e.productId).interested.add(e.customerId)
  }
  for (const e of netPaidOrders(events)) {
    const c = cell(regionOf(e), e.productId)
    c.orders += 1
    if (e.customerId) {
      c.buyers.add(e.customerId)
      c.interested.add(e.customerId)
    }
  }
  return [...cells.values()].map((c) => ({
    district: c.district,
    productId: c.productId,
    interested: c.interested.size,
    buyers: c.buyers.size,
    orders: c.orders,
  }))
}

export interface FunnelCounts {
  views: number
  clicks: number
  conversations: number
  paidOrders: number
}

/** Contadores por etapa de uma campanha ou parceiro. Cada etapa é independente. */
export function funnel(log: EventLog, scope: Scope, filter: { partnerId?: string; campaignId?: string } = {}): FunnelCounts {
  const events = scoped(log, scope).filter(
    (e) => (!filter.partnerId || e.partnerId === filter.partnerId) && (!filter.campaignId || e.campaignId === filter.campaignId),
  )
  return {
    views: events.filter((e) => e.stage === 'view').length,
    clicks: events.filter((e) => e.stage === 'click').length,
    conversations: events.filter((e) => e.stage === 'conversation').length,
    paidOrders: netPaidOrders(events).length,
  }
}

export interface PartnerResult {
  conversations: number
  paidOrders: number
  /** Conversas que geraram ao menos um pedido / conversas confirmadas. null quando não há conversa. */
  conversion: number | null
}

export function partnerResult(log: EventLog, scope: Scope, partnerId: string): PartnerResult {
  const events = scoped(log, scope).filter((e) => e.partnerId === partnerId)
  const convs = events.filter((e) => e.stage === 'conversation' && e.customerId)
  const convKeys = new Set(convs.map((e) => `${e.customerId}|${e.productId}`))
  const orders = netPaidOrders(events)
  const converted = new Set(orders.filter((o) => convKeys.has(`${o.customerId}|${o.productId}`)).map((o) => `${o.customerId}|${o.productId}`))
  return {
    conversations: convKeys.size,
    paidOrders: orders.length,
    conversion: convKeys.size ? converted.size / convKeys.size : null,
  }
}
