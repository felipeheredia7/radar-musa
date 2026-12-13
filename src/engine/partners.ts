import type { Business, LngLat } from '../providers/types'
import type { DemoBusiness, Product } from '../data/scenarios/types'

// Compatibilidade entre produto e parceiro, e ordem dos candidatos (seção 5).

const isDemoBusiness = (b: Business): b is DemoBusiness => Array.isArray((b as DemoBusiness).compatibleProducts)

/** Prioridade do segmento para o produto; null se incompatível. */
export function segmentPriority(product: Product, business: Business): number | null {
  if (isDemoBusiness(business)) {
    if (!business.compatibleProducts.includes(product.id)) return null
    // Na cena, a compatibilidade é cenográfica; a prioridade ainda segue a matriz.
    return product.partnerSegments.find((s) => s.segment === business.segment)?.priority ?? 99
  }
  return product.partnerSegments.find((s) => s.segment === business.segment)?.priority ?? null
}

export function isCompatible(product: Product, business: Business): boolean {
  return segmentPriority(product, business) != null
}

/** Distância em metros entre dois pontos (haversine). */
export function distanceMeters(a: LngLat, b: LngLat): number {
  const R = 6_371_008.8
  const rad = Math.PI / 180
  const dLat = (b[1] - a[1]) * rad
  const dLng = (b[0] - a[0]) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export interface Candidate {
  business: Business
  priority: number
  hasChannel: boolean
  distance: number | null
  /** Sem canal comercial, mas com ponto físico: a ação vira "Planejar visita". */
  action: 'proposal' | 'visit'
}

export type PartnerStatus = 'novo' | 'reservado' | 'abordado' | 'retorno' | 'aceitou' | 'ativo' | 'pausado' | 'recusou'

export interface CandidateOptions {
  origin?: LngLat | null // ponto de saída
  /** Situação por estabelecimento na carteira da aluna. */
  status?: Record<string, PartnerStatus>
  /** Reservado por outra aluna (só a indisponibilidade aparece). */
  reservedByOthers?: Set<string>
}

/**
 * Lista ordenada de candidatos novos: prioridade da categoria, canal verificável,
 * distância ao ponto de saída e ID estável. Retira recusas, ativos e retornos futuros.
 */
export function rankCandidates(product: Product, businesses: Business[], opts: CandidateOptions = {}): Candidate[] {
  const blocked: PartnerStatus[] = ['recusou', 'ativo', 'aceitou', 'retorno', 'pausado']
  return businesses
    .map((business) => ({ business, priority: segmentPriority(product, business) }))
    .filter((x): x is { business: Business; priority: number } => x.priority != null)
    .filter(({ business }) => !blocked.includes(opts.status?.[business.id] ?? 'novo'))
    .filter(({ business }) => !opts.reservedByOthers?.has(business.id))
    .map(({ business, priority }) => ({
      business,
      priority,
      hasChannel: !!business.commercialChannel,
      distance: opts.origin ? distanceMeters(opts.origin, business.position) : null,
      action: business.commercialChannel ? ('proposal' as const) : ('visit' as const),
    }))
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        Number(b.hasChannel) - Number(a.hasChannel) ||
        (a.distance ?? 0) - (b.distance ?? 0) ||
        a.business.id.localeCompare(b.business.id),
    )
}

/** Quantos parceiros compatíveis cada produto tem na área ("3 parceiros em Moinhos de Vento"). */
export function partnerCountByProduct(products: Product[], businesses: Business[]): Record<string, number> {
  return Object.fromEntries(products.map((p) => [p.id, businesses.filter((b) => isCompatible(p, b)).length]))
}

// ───────── Reserva de contato (seção 5) ─────────
// No piloto, roda no servidor de forma atômica. A regra é a mesma: uma reserva válida por local.

export interface Reservation {
  businessId: string
  accountId: string
  until: string // ISO
}

export type ReserveResult = { ok: true; reservations: Reservation[] } | { ok: false; reason: 'reservado_por_outra' }

/** Reserva por 24 h. Outra conta não reserva enquanto a reserva vale; a mesma conta renova. */
export function tryReserve(list: Reservation[], businessId: string, accountId: string, now: Date, hours = 24): ReserveResult {
  const live = list.filter((r) => r.until > now.toISOString())
  const held = live.find((r) => r.businessId === businessId)
  if (held && held.accountId !== accountId) return { ok: false, reason: 'reservado_por_outra' }
  const until = new Date(now.getTime() + hours * 3600_000).toISOString()
  return { ok: true, reservations: [...live.filter((r) => r.businessId !== businessId), { businessId, accountId, until }] }
}

/** Liberação antecipada, só pela dona da reserva. */
export function releaseReservation(list: Reservation[], businessId: string, accountId: string): Reservation[] {
  return list.filter((r) => !(r.businessId === businessId && r.accountId === accountId))
}

/** Locais reservados por outras contas: a aluna vê só a indisponibilidade. */
export function reservedByOthers(list: Reservation[], accountId: string, now: Date): Set<string> {
  return new Set(list.filter((r) => r.until > now.toISOString() && r.accountId !== accountId).map((r) => r.businessId))
}
