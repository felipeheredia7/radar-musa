import type { Product } from '../data/scenarios/types'
import type { Business } from '../providers/types'

// Campanha por aluna, parceiro, produto e versão da oferta (seção 5, "Origem").
// Tokens opacos diferentes para Status e balcão; referência curta para a conversa.

export type CampaignChannel = 'status' | 'balcao'
export type SaleMode = 'estoque' | 'afiliada'

export interface Campaign {
  id: string
  accountId: string
  partnerId: string
  productId: string
  offerVersion: number
  saleMode: SaleMode
  ref: string // ex.: AU7K
  tokens: Record<CampaignChannel, string>
  status: 'ativa' | 'pausada'
  createdAt: string
}

/** Hash estável (FNV-1a de 32 bits): mesma entrada, mesmo token em toda gravação. */
export function stableHash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // sem 0/O, 1/I/L

function encode(n: number, len: number): string {
  let out = ''
  let x = n
  for (let i = 0; i < len; i++) {
    out += ALPHABET[x % ALPHABET.length]
    x = Math.floor(x / ALPHABET.length) || stableHash(out + x)
  }
  return out
}

/** Token opaco de 10 caracteres para /p/{token}. Não revela parceiro nem aluna. */
export function campaignToken(campaignId: string, channel: CampaignChannel): string {
  const a = stableHash(`${campaignId}|${channel}|a`)
  const b = stableHash(`${campaignId}|${channel}|b`)
  return (encode(a, 5) + encode(b, 5)).toLowerCase()
}

/** Referência curta: duas letras do parceiro + dois caracteres. Ex.: Studio Aurora → AU7K. */
export function campaignRef(partnerName: string, campaignId: string, override?: string): string {
  if (override) return override
  const words = partnerName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .split(/\s+/)
    .filter((w) => !['STUDIO', 'CASA', 'ESPACO', 'SALAO', 'ESMALTERIA', 'DE', 'DA', 'DO'].includes(w))
  const base = (words.at(-1) ?? partnerName.toUpperCase()).replace(/[^A-Z]/g, '').slice(0, 2).padEnd(2, 'X')
  return base + encode(stableHash(campaignId), 2)
}

export function buildCampaign(input: {
  accountId: string
  partner: Business
  product: Product
  saleMode: SaleMode
  offerVersion?: number
  refOverride?: string
  now: string
}): Campaign {
  const offerVersion = input.offerVersion ?? 1
  const id = `cmp:${input.accountId}:${input.partner.id}:${input.product.id}:v${offerVersion}`
  return {
    id,
    accountId: input.accountId,
    partnerId: input.partner.id,
    productId: input.product.id,
    offerVersion,
    saleMode: input.saleMode,
    ref: campaignRef(input.partner.name, id, input.refOverride),
    tokens: { status: campaignToken(id, 'status'), balcao: campaignToken(id, 'balcao') },
    status: 'ativa',
    createdAt: input.now,
  }
}

/** Mensagem que a cliente envia pelo WhatsApp, com a origem identificada (seção 5). */
export function customerMessage(product: Product, partner: Business, ref: string): string {
  return `Oi! Vi o ${product.shortName} pelo ${partner.name}. Queria saber o valor. Ref. ${ref}`
}

/** Abordagem para a vendedora revisar antes de enviar (seção 5). */
export function approachText(sellerName: string, product: Product, partner: Business, mode: SaleMode): string {
  const service =
    mode === 'estoque' ? 'Eu respondo às clientes e combino as entregas.' : 'Eu respondo às clientes e envio o link de compra.'
  const hello = sellerName.trim() ? `Oi, sou a ${sellerName.trim()}, aqui da região.` : 'Oi! Sou revendedora aqui da região.'
  return `${hello} Pensei em montar uma arte do ${product.shortName} com o nome do ${partner.name} pra vocês divulgarem no Status. ${service} Posso te mostrar uma prévia?`
}

/** Frase da peça. Só condições aprovadas: sem preço, desconto ou promessa não cadastrada. */
export function offerLine(product: Product, mode: SaleMode, stockInArea: number): { line: string; availability: string } {
  const line =
    product.family === 'body-splash'
      ? 'Uma sugestão de presente. Chame no link e consulte.'
      : product.family === 'gloss'
        ? 'Uma vitrine de acabamentos. Chame no link e consulte as opções.'
        : product.family === 'creatina'
          ? 'Creatina em goma. Chame no link e tire suas dúvidas.'
          : 'Chame no link e consulte.'
  // Pronta entrega só com estoque validado na área (seção 5, "Kit de divulgação").
  const availability =
    mode === 'estoque' ? (stockInArea > 0 ? 'Pronta entrega na região' : 'Consulte disponibilidade') : 'Consulte o prazo de envio'
  return { line, availability }
}

/** URL pública da oferta. Em demo, a base é configurável (VITE_DEMO_BASE_URL). */
export const demoBaseUrl = () => (import.meta.env.VITE_DEMO_BASE_URL as string | undefined) || location.origin

export function offerUrl(base: string, token: string): string {
  return `${base.replace(/\/$/, '')}/p/${token}`
}
