import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PartnerStatus } from '../engine/partners'
import type { Campaign } from '../engine/campaign'
import { addEvent, emptyLog, type EventLog, type OperationEvent } from '../engine/events'
import { DEMO_ACCOUNT, DEMO_TODAY } from '../data/scenarios/history'
import type { CustomerRequest } from '../engine/today'
import type { LngLat } from '../providers/types'

// Operação da aluna na demo: situação dos parceiros, campanhas e eventos executados.
// Persistido localmente; "Reiniciar demonstração" volta ao estado inicial (seção 7).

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
  /** Unidades em estoque local na área, por produto (valida "pronta entrega"). */
  stock: Record<string, number>
  partners: Record<string, PartnerRecord>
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
  scheduleFollowUp: (businessId: string, day: string, note: string) => void
  refuse: (businessId: string, note?: string) => void
  resolveRequest: (id: string) => void
  markKit: (campaignId: string) => void
  reset: () => void
}

const initial = {
  accountId: DEMO_ACCOUNT,
  sellerName: 'Camila',
  stock: { 'VEL-BS-DGI': 6, 'VEL-GL-DOM': 4, 'VEL-CR-GUM': 0 } as Record<string, number>,
  partners: {} as Record<string, PartnerRecord>,
  campaigns: [] as Campaign[],
  events: [] as OperationEvent[],
  // Duas mensagens fictícias que chegaram hoje; ficam fora do histórico de 30 dias completos.
  requests: [
    {
      id: 'req-0231',
      customerId: 'cli-0231',
      productId: 'VEL-GL-DOM',
      district: 'Moinhos de Vento',
      note: 'Perguntou o valor do Gloss',
      receivedAt: `${DEMO_TODAY}T08:42:00-03:00`,
      status: 'aguardando',
    },
    {
      id: 'req-0236',
      customerId: 'cli-0236',
      productId: 'VEL-BS-DGI',
      district: 'Rio Branco',
      note: 'Quer receber no sábado',
      receivedAt: `${DEMO_TODAY}T09:15:00-03:00`,
      status: 'aguardando',
    },
  ] as CustomerRequest[],
  kitDelivered: {} as Record<string, string>,
  origin: [-51.2031, -30.0262] as LngLat,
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
      markKit: (campaignId) => set((s) => ({ kitDelivered: { ...s.kitDelivered, [campaignId]: nowIso() } })),
      reset: () =>
        set({
          ...initial,
          partners: {},
          campaigns: [],
          events: [],
          requests: initial.requests.map((r) => ({ ...r })),
          kitDelivered: {},
        }),
    }),
    {
      name: 'radar-musa-ops',
      version: 1,
      // As duas mensagens da cena continuam chegando "hoje" enquanto ninguém as atende.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<typeof current>
        const seeded = new Map(initial.requests.map((r) => [r.id, r.receivedAt]))
        const requests = (p.requests ?? current.requests).map((r) =>
          seeded.has(r.id) && r.status === 'aguardando' ? { ...r, receivedAt: seeded.get(r.id)! } : r,
        )
        return { ...current, ...p, requests }
      },
    },
  ),
)

export const partnerStatus = (id: string): PartnerStatus => useOps.getState().partners[id]?.status ?? 'novo'
