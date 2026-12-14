import type { Business } from '../providers/types'
import type { Campaign } from '../engine/campaign'
import type { OperationEvent } from '../engine/events'
import type { CustomerRequest } from '../engine/today'
import { useOps, type PartnerRecord } from '../state/ops'
import { supabase } from './supabase'

// Sincroniza a operação da revendedora com o Supabase.
// Ao entrar: o que está na nuvem substitui o estado do aparelho. Depois: cada mudança sobe em lote (800 ms).

type Ops = ReturnType<typeof useOps.getState>
let stop: (() => void) | null = null
let generation = 0
let flush: (() => Promise<void>) | null = null

export async function flushChanges() {
  await flush?.()
}

export async function startSync(userId: string): Promise<void> {
  stopSync()
  if (!supabase) throw new Error('Supabase indisponível')
  const db = supabase
  const ticket = generation
  const { data, error } = await db.auth.getUser()
  if (ticket !== generation) return
  if (error || data.user?.id !== userId || data.user.is_anonymous) throw new Error('Não foi possível validar a sessão.')
  const [profile, stock, partners, campaigns, requests, events] = await Promise.all([
    db.from('profiles').select('seller_name, seller_phone').eq('id', userId).maybeSingle(),
    db.from('stock').select('product_id, units').eq('owner', userId),
    db.from('partners').select('*').eq('owner', userId),
    db.from('campaigns').select('*').eq('owner', userId),
    db.from('requests').select('*').eq('owner', userId).order('received_at'),
    db.from('events').select('*').eq('owner', userId).order('at'),
  ])
  if (ticket !== generation) return
  if ([profile, stock, partners, campaigns, requests, events].some((r) => r.error)) {
    throw new Error('Falha ao carregar a conta.')
  }
  const known: Record<string, Business> = {}
  const partnerMap: Record<string, PartnerRecord> = {}
  for (const p of partners.data ?? []) {
    known[p.business_id] = p.business as Business
    partnerMap[p.business_id] = {
      status: p.status,
      history: p.history ?? [],
      reservedUntil: p.reserved_until,
      followUp: p.follow_up,
      followUpNote: p.follow_up_note,
    }
  }
  const kitDelivered: Record<string, string> = {}
  for (const c of campaigns.data ?? []) if (c.kit_delivered_at) kitDelivered[c.id] = c.kit_delivered_at
  useOps.setState({
    accountId: userId,
    origin: null,
    sellerName: profile.data?.seller_name ?? '',
    sellerPhone: profile.data?.seller_phone ?? '',
    stock: Object.fromEntries((stock.data ?? []).map((s) => [s.product_id, s.units])),
    partners: partnerMap,
    known,
    campaigns: (campaigns.data ?? []).map(
      (c): Campaign => ({
        id: c.id,
        accountId: userId,
        partnerId: c.partner_id,
        productId: c.product_id,
        offerVersion: c.offer_version,
        saleMode: c.sale_mode,
        ref: c.ref,
        tokens: { status: c.token_status, balcao: c.token_balcao },
        status: c.status,
        createdAt: c.created_at,
      }),
    ),
    kitDelivered,
    requests: (requests.data ?? []).map(
      (r): CustomerRequest => ({
        id: r.id,
        customerId: r.customer_id ?? r.id,
        productId: r.product_id,
        district: r.district,
        note: r.note,
        receivedAt: r.received_at,
        status: r.status,
        ref: r.ref,
      }),
    ),
    events: (events.data ?? []).map(
      (e): OperationEvent => ({
        key: e.key,
        accountId: userId,
        stage: e.stage,
        at: e.at,
        productId: e.product_id,
        campaignId: e.campaign_id,
        partnerId: e.partner_id,
        channel: e.channel,
        customerId: e.customer_id,
        district: e.district,
        orderOrigin: e.order_origin,
        externalOrderId: e.external_order_id,
        refundFull: e.refund_full,
        isPreview: e.is_preview,
      }),
    ),
  })
  let last = useOps.getState()
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue = Promise.resolve()
  // As gravações são sequenciais. Ao sair, aguarde inclusive as que ainda estão no temporizador.
  const save = () => {
    clearTimeout(timer)
    queue = queue.catch(() => {}).then(async () => {
      if (ticket !== generation) return
      const current = useOps.getState()
      if (last === current || current.accountId !== userId) return
      await push(userId, last, current)
      last = current
    })
    return queue
  }
  flush = save
  const unsub = useOps.subscribe(() => {
    clearTimeout(timer)
    timer = setTimeout(() => { void save().catch(() => { /* nova tentativa na próxima alteração ou ao sair */ }) }, 800)
  })
  stop = () => { clearTimeout(timer); unsub() }
}

export function stopSync() {
  generation++
  stop?.()
  stop = null
  flush = null
  useOps.getState().reset()
}

const changed = <T,>(a: Record<string, T>, b: Record<string, T>) => Object.keys(b).filter((k) => a[k] !== b[k])

async function push(userId: string, a: Ops, b: Ops) {
  if (!supabase) return
  const db = supabase
  // Em ordem: campanhas antes dos eventos que apontam para elas.
  const jobs: (() => PromiseLike<{ error: unknown }>)[] = []
  if (a.sellerName !== b.sellerName || a.sellerPhone !== b.sellerPhone) {
    jobs.push(() => db.from('profiles').upsert({ id: userId, seller_name: b.sellerName.slice(0, 40), seller_phone: b.sellerPhone }))
  }
  const stock = changed(a.stock, b.stock)
  if (stock.length) jobs.push(() => db.from('stock').upsert(stock.map((k) => ({ owner: userId, product_id: k, units: b.stock[k] }))))
  const partners = [...new Set([...changed(a.partners, b.partners), ...changed(a.known, b.known)])].filter((k) => b.known[k])
  if (partners.length) {
    jobs.push(() =>
      db.from('partners').upsert(
        partners.map((k) => {
          const r = b.partners[k]
          return {
            owner: userId,
            business_id: k,
            business: b.known[k],
            status: r?.status ?? 'novo',
            history: r?.history ?? [],
            reserved_until: r?.reservedUntil ?? null,
            follow_up: r?.followUp ?? null,
            follow_up_note: r?.followUpNote ?? null,
            updated_at: new Date().toISOString(),
          }
        }),
      ),
    )
  }
  const camps = b.campaigns.filter((c) => !a.campaigns.includes(c) || a.kitDelivered[c.id] !== b.kitDelivered[c.id])
  if (camps.length) {
    jobs.push(() =>
      db.from('campaigns').upsert(
        camps.map((c) => ({
          id: c.id,
          owner: userId,
          partner_id: c.partnerId,
          product_id: c.productId,
          offer_version: c.offerVersion,
          sale_mode: c.saleMode,
          ref: c.ref,
          token_status: c.tokens.status,
          token_balcao: c.tokens.balcao,
          status: c.status,
          kit_delivered_at: b.kitDelivered[c.id] ?? null,
          created_at: c.createdAt,
        })),
      ),
    )
  }
  const reqs = b.requests.filter((r) => !a.requests.includes(r))
  if (reqs.length) {
    jobs.push(() =>
      db.from('requests').upsert(
        reqs.map((r) => ({
          id: r.id,
          owner: userId,
          product_id: r.productId,
          district: r.district,
          note: r.note.slice(0, 120),
          ref: r.ref ?? null,
          status: r.status,
          received_at: r.receivedAt,
        })),
      ),
    )
  }
  const evs = b.events.filter((e) => !a.events.includes(e))
  if (evs.length) {
    jobs.push(() =>
      db.from('events').upsert(
        evs.map((e) => ({
          owner: userId,
          key: e.key,
          stage: e.stage,
          at: e.at,
          product_id: e.productId,
          campaign_id: e.campaignId ?? null,
          partner_id: e.partnerId ?? null,
          channel: e.channel ?? null,
          district: e.district ?? null,
          order_origin: e.orderOrigin ?? null,
          external_order_id: e.externalOrderId ?? null,
          refund_full: !!e.refundFull,
          is_preview: !!e.isPreview,
        })),
        { onConflict: 'owner,key', ignoreDuplicates: true },
      ),
    )
  }
  for (const job of jobs) {
    if (useOps.getState().accountId !== userId) return
    const result = await job()
    if (result.error) throw result.error
  }
}
