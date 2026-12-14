import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PartnerStatus } from '../engine/partners'
import type { Campaign } from '../engine/campaign'
import { addEvent, emptyLog, type EventLog, type OperationEvent } from '../engine/events'
import { DEMO_ACCOUNT } from '../data/scenarios/history'
import type { CustomerRequest } from '../engine/today'
import type { Business, LngLat } from '../providers/types'

// Operação da revendedora: situação dos parceiros, campanhas e eventos executados.
// Os dados privados vêm do Supabase. Não reidrate dados de outra sessão neste aparelho.

export interface PartnerRecord {
  status: PartnerStatus
  history: { status: PartnerStatus; at: string; note?: string }[]
  /** Reserva de contato (24 h) ao escolher "Vou abordar". */
  reservedUntil?: string | null
  /** Retorno agendado (AAAA-MM-DD) e o que ficou combinado. */
  followUp?: string | null
  followUpNote?: string | null
}

interface OpsState {
  accountId: string
  sellerName: string
  /** WhatsApp da revendedora, só dígitos com DDD (a página da oferta abre a conversa com ele). */
  sellerPhone: string
  /** Unidades em estoque local na área, por produto (valida "pronta entrega"). */
  stock: Record<string, number>
  partners: Record<string, PartnerRecord>
  /** Locais reais com que a revendedora já interagiu (para a fila de Hoje e as propostas). */
  known: Record<string, Business>
  campaigns: Campaign[]
  /** Eventos executados durante a demo (o histórico fictício fica à parte). */
  events: OperationEvent[]
  /** Solicitações de clientes aguardando resposta (carteira da aluna). */
  requests: CustomerRequest[]
  /** Campanhas cujo Story já foi baixado (tira a tarefa "Preparar Story"). */
  kitDelivered: Record<string, string>
  /** Ponto de saída da vendedora, para a distância na fila. */
  origin: LngLat | null
  setStatus: (businessId: string, status: PartnerStatus, note?: string) => void
  reserve: (businessId: string, hours?: number) => void
  upsertCampaign: (c: Campaign) => void
  setCampaignStatus: (id: string, status: Campaign['status']) => void
  record: (e: OperationEvent) => boolean
  setSellerName: (name: string) => void
  setSellerPhone: (phone: string) => void
  setStock: (productId: string, units: number) => void
  scheduleFollowUp: (businessId: string, day: string, note: string) => void
  refuse: (businessId: string, note?: string) => void
  resolveRequest: (id: string) => void
  /** Pedido ou pergunta de cliente que chegou à revendedora (WhatsApp, balcão, indicação). */
  addRequest: (productId: string, district: string | null, note: string) => void
  /** Atende o pedido e registra a conversa; com venda, registra também o pedido pago. */
  closeRequest: (id: string, sold: boolean) => void
  markKit: (campaignId: string) => void
  remember: (b: Business) => void
  reset: () => void
}

const initial = {
  accountId: DEMO_ACCOUNT,
  sellerName: '',
  sellerPhone: '',
  stock: {} as Record<string, number>,
  partners: {} as Record<string, PartnerRecord>,
  known: {} as Record<string, Business>,
  campaigns: [] as Campaign[],
  events: [] as OperationEvent[],
  requests: [] as CustomerRequest[],
  kitDelivered: {} as Record<string, string>,
  origin: null as LngLat | null,
}

const nowIso = () => new Date().toISOString()

export const useOps = create<OpsState>()(
  persist(
    (set, get) => ({
      ...initial,
      setStatus: (id, status, note) =>
        set((s) => {
          const prev = s.partners[id] ?? { status: 'novo', history: [] }
          if (prev.status === status) return s
          return {
            partners: {
              ...s.partners,
              [id]: { ...prev, status, history: [...prev.history, { status, at: nowIso(), note }] },
            },
          }
        }),
      reserve: (id, hours = 24) =>
        set((s) => {
          const prev = s.partners[id] ?? { status: 'novo', history: [] }
          const until = new Date(Date.now() + hours * 3600_000).toISOString()
          return {
            partners: {
              ...s.partners,
              [id]: { ...prev, status: 'reservado', reservedUntil: until, history: [...prev.history, { status: 'reservado', at: nowIso() }] },
            },
          }
        }),
      upsertCampaign: (c) => set((s) => ({ campaigns: [...s.campaigns.filter((x) => x.id !== c.id), c] })),
      setCampaignStatus: (id, status) => set((s) => ({ campaigns: s.campaigns.map((c) => (c.id === id ? { ...c, status } : c)) })),
      // Idempotente: a mesma chave não cria um segundo evento.
      record: (e) => {
        const log: EventLog = get().events.reduce((l, ev) => addEvent(l, ev).log, emptyLog())
        const res = addEvent(log, e)
        if (res.created) set((s) => ({ events: [...s.events, e] }))
        return res.created
      },
      setSellerName: (sellerName) => set({ sellerName }),
      setStock: (productId, units) => set((s) => ({ stock: { ...s.stock, [productId]: Math.max(0, Math.min(999, Math.floor(units))) } })),
      setSellerPhone: (phone) => set({ sellerPhone: phone.replace(/\D/g, '').slice(0, 11) }),
      // Adiar exige data; o retorno some da fila até o dia combinado.
      scheduleFollowUp: (id, day, note) =>
        set((s) => {
          const prev = s.partners[id] ?? { status: 'novo', history: [] }
          return {
            partners: {
              ...s.partners,
              [id]: {
                ...prev,
                status: 'retorno',
                followUp: day,
                followUpNote: note,
                reservedUntil: null,
                history: [...prev.history, { status: 'retorno', at: nowIso(), note: `${day} · ${note}` }],
              },
            },
          }
        }),
      // Recusa ou pedido de interrupção bloqueia nova abordagem automática.
      refuse: (id, note) =>
        set((s) => {
          const prev = s.partners[id] ?? { status: 'novo', history: [] }
          return {
            partners: {
              ...s.partners,
              [id]: { ...prev, status: 'recusou', followUp: null, reservedUntil: null, history: [...prev.history, { status: 'recusou', at: nowIso(), note }] },
            },
          }
        }),
      resolveRequest: (id) => set((s) => ({ requests: s.requests.map((r) => (r.id === id ? { ...r, status: 'atendida' } : r)) })),
      addRequest: (productId, district, note) =>
        set((s) => {
          const id = crypto.randomUUID()
          const r: CustomerRequest = { id, customerId: id, productId, district, note: note.trim().slice(0, 120), receivedAt: nowIso(), status: 'aguardando' }
          return { requests: [...s.requests, r] }
        }),
      closeRequest: (id, sold) => {
        const r = get().requests.find((x) => x.id === id)
        if (!r) return
        const base = { accountId: get().accountId, at: nowIso(), productId: r.productId, customerId: r.customerId, district: r.district }
        get().record({ ...base, key: `conv:${r.id}`, stage: 'conversation' })
        if (sold) get().record({ ...base, key: `order:${r.id}`, stage: 'order_paid', orderOrigin: 'manual', externalOrderId: r.id })
        get().resolveRequest(id)
      },
      markKit: (campaignId) => set((s) => ({ kitDelivered: { ...s.kitDelivered, [campaignId]: nowIso() } })),
      remember: (b) => set((s) => (s.known[b.id] ? s : { known: { ...s.known, [b.id]: b } })),
      reset: () => set({ ...initial, partners: {}, known: {}, campaigns: [], events: [], requests: [], kitDelivered: {} }),
    }),
    {
      name: 'radar-musa-ops',
      // Substitui o cache antigo por um marcador vazio. As operações ficam apenas em memória.
      skipHydration: true,
      partialize: () => ({}),
    },
  ),
)

export const partnerStatus = (id: string): PartnerStatus => useOps.getState().partners[id]?.status ?? 'novo'
