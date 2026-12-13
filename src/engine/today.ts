import type { Business, BusinessSegment, LngLat } from '../providers/types'
import type { Product } from '../data/scenarios/types'
import { rankCandidates, type PartnerStatus } from './partners'
import { addDays } from './dates'
import { fmtInt } from './format'

// Fila Hoje (seção 2, "A fila diária"; seção 5, "Quem entra na fila de hoje").
// Ordem: solicitações de clientes aguardando → retornos combinados até hoje →
// material de parcerias aceitas → novos estabelecimentos. Cada tarefa tem motivo e ação.

export interface CustomerRequest {
  id: string
  /** Identificador interno da cliente (nunca telefone ou nome). */
  customerId: string
  productId: string
  district: string | null
  /** O que a cliente pediu, em poucas palavras. */
  note: string
  receivedAt: string // ISO
  status: 'aguardando' | 'atendida'
  ref?: string | null
}

export interface PartnerState {
  status: PartnerStatus
  followUp?: string | null // AAAA-MM-DD, no fuso da operação
  followUpNote?: string | null
}

export interface CampaignLite {
  id: string
  partnerId: string
  productId: string
  status: 'ativa' | 'pausada'
}

export interface TodayInput {
  today: string // AAAA-MM-DD
  requests: CustomerRequest[]
  partners: Record<string, PartnerState>
  campaigns: CampaignLite[]
  /** Campanhas cujo Story já foi baixado. */
  kitDelivered: Record<string, string>
  /** Todos os estabelecimentos conhecidos (para nomear retornos fora da área). */
  directory: Business[]
  /** Estabelecimentos da área escolhida. */
  areaBusinesses: Business[]
  product: Product | null
  products: Product[]
  origin?: LngLat | null
  maxSuggestions?: number
}

interface TaskBase {
  id: string
  title: string
  reason: string
}
export type TodayTask =
  | (TaskBase & { kind: 'request'; request: CustomerRequest })
  | (TaskBase & { kind: 'followup'; businessId: string; due: string; overdue: boolean })
  | (TaskBase & { kind: 'kit'; businessId: string; productId: string; campaignId: string })
  | (TaskBase & { kind: 'suggestion'; businessId: string; productId: string; action: 'proposal' | 'visit'; reserved: boolean })

const NOUN: Record<BusinessSegment, string> = {
  salao: 'salão',
  esmalteria: 'esmalteria',
  estudio_beleza: 'estúdio de beleza',
  maquiagem: 'maquiadora',
  sobrancelha: 'estúdio de sobrancelha',
  academia: 'academia',
  estudio_treino: 'estúdio de treino',
  loja_esportiva: 'loja esportiva',
}

const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`

/** "chegou hoje às 09:15", "desde ontem", "desde 03/12". */
export function sinceLabel(iso: string, today: string): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  if (day === today) {
    const hm = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
    return `chegou hoje às ${hm}`
  }
  if (day === addDays(today, -1)) return 'aguardando desde ontem'
  return `aguardando desde ${ddmm(day)}`
}

export function distanceLabel(m: number): string {
  if (m < 1000) return `${Math.max(50, Math.round(m / 50) * 50)} m`
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`
}

export function buildToday(input: TodayInput): TodayTask[] {
  const { today, products } = input
  const pName = (id: string) => products.find((p) => p.id === id)?.shortName ?? id
  const biz = (id: string) => input.directory.find((b) => b.id === id) ?? input.areaBusinesses.find((b) => b.id === id)
  const tasks: TodayTask[] = []

  // 1. Clientes esperando resposta, da mais antiga para a mais nova.
  for (const r of input.requests.filter((x) => x.status === 'aguardando').sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))) {
    tasks.push({
      kind: 'request',
      id: `req:${r.id}`,
      request: r,
      title: `Responder cliente · ${r.note}`,
      reason: `${pName(r.productId)} · ${r.district ?? 'Região não informada'} · ${sinceLabel(r.receivedAt, today)}`,
    })
  }

  // 2. Retornos combinados para hoje (ou atrasados). Retornos futuros ficam fora.
  const followUps = Object.entries(input.partners)
    .filter(([, s]) => s.status === 'retorno' && s.followUp && s.followUp <= today)
    .sort(([a, x], [b, y]) => x.followUp!.localeCompare(y.followUp!) || a.localeCompare(b))
  for (const [id, s] of followUps) {
    const b = biz(id)
    if (!b) continue
    const overdue = s.followUp! < today
    tasks.push({
      kind: 'followup',
      id: `fu:${id}`,
      businessId: id,
      due: s.followUp!,
      overdue,
      title: `${overdue ? `Retomar · combinado para ${ddmm(s.followUp!)}` : 'Retomar hoje'} · ${s.followUpNote?.trim() || 'Retorno combinado'}`,
      reason: `${b.name} · ${NOUN[b.segment]}`,
    })
  }

  // 3. Parceria aceita sem material entregue.
  for (const c of input.campaigns) {
    if (c.status !== 'ativa' || input.kitDelivered[c.id]) continue
    const st = input.partners[c.partnerId]?.status
    if (st !== 'ativo' && st !== 'aceitou') continue
    const b = biz(c.partnerId)
    if (!b) continue
    tasks.push({
      kind: 'kit',
      id: `kit:${c.id}`,
      businessId: b.id,
      productId: c.productId,
      campaignId: c.id,
      title: 'Preparar Story · Parceria aceita',
      reason: `${b.name} · ${pName(c.productId)}`,
    })
  }

  // 4. Novos estabelecimentos para o produto escolhido, na área escolhida.
  if (input.product) {
    const status = Object.fromEntries(Object.entries(input.partners).map(([id, s]) => [id, s.status]))
    const list = rankCandidates(input.product, input.areaBusinesses, { status, origin: input.origin ?? null })
      .filter((c) => {
        const st = status[c.business.id] ?? 'novo'
        return st === 'novo' || st === 'reservado'
      })
      .slice(0, input.maxSuggestions ?? 3)
    for (const c of list) {
      const noun = NOUN[c.business.segment]
      tasks.push({
        kind: 'suggestion',
        id: `sug:${c.business.id}:${input.product.id}`,
        businessId: c.business.id,
        productId: input.product.id,
        action: c.action,
        reserved: status[c.business.id] === 'reservado',
        title: `${c.action === 'visit' ? 'Visitar' : 'Conhecer'} ${noun} · ${c.distance != null ? `${distanceLabel(c.distance)} do ponto de saída` : 'Dentro da sua área'}`,
        reason: `${c.business.name} · para ${input.product.shortName}`,
      })
    }
  }
  return tasks
}

const WORDS = ['Zero', 'Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez', 'Onze', 'Doze', 'Treze', 'Catorze', 'Quinze', 'Dezesseis', 'Dezessete', 'Dezoito', 'Dezenove', 'Vinte']

/** Número por extenso no começo da frase ("Oito clientes"). */
export const countWord = (n: number) => (n >= 0 && n < WORDS.length ? WORDS[n] : fmtInt(n))

export interface NextAction {
  text: string
  cta: string
  productId: string
  district: string
}

/**
 * Sugestão concreta quando há resultado suficiente (seção 2, item 5).
 * Só usa células já protegidas (compradoras ≥ limiar) e pede candidatos ainda não abordados.
 */
export function nextAction(
  cells: { district: string; productId: string; buyers: number | null }[],
  opts: { product: Product; segmentNoun: string; remaining: number },
): NextAction | null {
  const best = cells
    .filter((c) => c.productId === opts.product.id && c.buyers != null && c.district !== 'Região não informada')
    .sort((a, b) => (b.buyers as number) - (a.buyers as number) || a.district.localeCompare(b.district))[0]
  if (!best) return null
  const n = best.buyers as number
  return {
    text: `${countWord(n)} ${n === 1 ? 'cliente comprou' : 'clientes compraram'} ${opts.product.shortName} em ${best.district}.`,
    cta: opts.remaining > 0 ? `Ver ${opts.segmentNoun} que ainda não abordei` : 'Ver outros produtos para este bairro',
    productId: opts.product.id,
    district: best.district,
  }
}

export const segmentNounPlural: Record<BusinessSegment, string> = {
  salao: 'salões',
  esmalteria: 'esmalterias',
  estudio_beleza: 'estúdios',
  maquiagem: 'maquiadoras',
  sobrancelha: 'estúdios de sobrancelha',
  academia: 'academias',
  estudio_treino: 'estúdios de treino',
  loja_esportiva: 'lojas esportivas',
}
