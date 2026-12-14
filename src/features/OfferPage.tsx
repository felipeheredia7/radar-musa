import { useEffect, useRef, useState } from 'react'
import { appScenario } from '../data/scenarios'
import { customerMessage, offerLine, type CampaignChannel, type SaleMode } from '../engine/campaign'
import type { Business } from '../providers/types'
import { useOps } from '../state/ops'
import { ProductArt } from '../components/ProductArt'
import { useModalFocus } from '../hooks/useModalFocus'
import { supabase } from '../cloud/supabase'

/** O que a página pública precisa de uma campanha; nada além disso sai do banco. */
interface Offer {
  campaignId: string
  productId: string
  saleMode: SaleMode
  ref: string
  status: 'ativa' | 'pausada'
  channel: CampaignChannel
  partnerName: string
  sellerName: string
  sellerPhone: string
  stockUnits: number
}

/** Prévia dentro do app: a campanha está no aparelho da revendedora. */
function useLocalOffer(token: string): Offer | null {
  const campaign = useOps((s) => s.campaigns.find((c) => c.tokens.status === token || c.tokens.balcao === token))
  const known = useOps((s) => s.known)
  const stock = useOps((s) => s.stock)
  const sellerName = useOps((s) => s.sellerName)
  const sellerPhone = useOps((s) => s.sellerPhone)
  const partner = campaign ? known[campaign.partnerId] : undefined
  if (!campaign || !partner) return null
  return {
    campaignId: campaign.id,
    productId: campaign.productId,
    saleMode: campaign.saleMode,
    ref: campaign.ref,
    status: campaign.status,
    channel: campaign.tokens.status === token ? 'status' : 'balcao',
    partnerName: partner.name,
    sellerName,
    sellerPhone,
    stockUnits: stock[campaign.productId] ?? 0,
  }
}

/**
 * Oferta pública /p/{token}. Abre sem login no celular da cliente, mostra só campos de oferta
 * e abre a conversa no WhatsApp da revendedora com a origem identificada.
 */
export function OfferPage({ token, preview = false }: { token: string; preview?: boolean }) {
  const localOffer = useLocalOffer(token)
  const local = preview ? localOffer : null
  const [remote, setRemote] = useState<Offer | null | 'loading'>(local || !supabase ? null : 'loading')
  const [sent, setSent] = useState(false)
  const viewed = useRef(false)
  const offer = local ?? (remote === 'loading' ? null : remote)

  useEffect(() => {
    if (local || !supabase) return
    let alive = true
    void supabase.rpc('offer_by_token', { p_token: token }).then(({ data }) => {
      const r = (data as Record<string, unknown>[] | null)?.[0]
      if (!alive) return
      setRemote(
        r
          ? {
              campaignId: String(r.campaign_id),
              productId: String(r.product_id),
              saleMode: r.sale_mode as SaleMode,
              ref: String(r.ref),
              status: r.status as Offer['status'],
              channel: r.channel as CampaignChannel,
              partnerName: String(r.partner_name ?? ''),
              sellerName: String(r.seller_name ?? ''),
              sellerPhone: String(r.seller_phone ?? ''),
              stockUnits: Number(r.stock_units ?? 0),
            }
          : null,
      )
    })
    return () => {
      alive = false
    }
  }, [local, token])

  // Visita e clique: na prévia contam no aparelho (marcados como prévia); na página pública, no banco.
  const track = (stage: 'view' | 'click') => {
    if (!offer) return
    const key = `${stage}:${token}:${Date.now()}`
    if (local) {
      useOps.getState().record({
        key,
        accountId: useOps.getState().accountId,
        stage,
        at: new Date().toISOString(),
        productId: offer.productId,
        campaignId: offer.campaignId,
        partnerId: useOps.getState().campaigns.find((c) => c.id === offer.campaignId)?.partnerId ?? null,
        channel: offer.channel,
        isPreview: preview,
      })
    } else if (supabase) {
      void supabase.rpc('record_offer_event', { p_token: token, p_stage: stage, p_key: key, p_preview: preview })
    }
  }
  const trackRef = useRef(track)
  useEffect(() => {
    trackRef.current = track
  })
  useEffect(() => {
    if (!offer || viewed.current) return
    viewed.current = true
    trackRef.current('view')
  }, [offer])

  const product = offer && appScenario.products.find((p) => p.id === offer.productId)
  if (remote === 'loading' && !local) return <main className="offer offer--missing" aria-busy="true" />
  if (!offer || !product) {
    return (
      <main className="offer offer--missing">
        <h1>Oferta não encontrada</h1>
        <p>Este link não corresponde a uma oferta ativa.</p>
      </main>
    )
  }

  const sellerName = offer.sellerName.trim() || 'a revendedora'
  const paused = offer.status === 'pausada'
  const { line, availability } = offerLine(product, offer.saleMode, offer.stockUnits)
  const message = customerMessage(product, { name: offer.partnerName } as Business, offer.ref)
  const canChat = offer.sellerPhone.length >= 10

  const openWhatsApp = () => {
    track('click')
    setSent(true)
    // Abre a conversa real no WhatsApp da revendedora, com a mensagem e a referência da indicação.
    if (canChat) window.open(`https://wa.me/55${offer.sellerPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
  }

  return (
    <main className="offer">
      <p className="offer__eyebrow">Indicação de {offer.partnerName}</p>
      <div className="offer__art">
        {product.image ? (
          <img src={`${import.meta.env.BASE_URL}${product.image}`} alt={product.name} className="offer__photo" />
        ) : (
          <ProductArt kind={product.illustration} size={150} />
        )}
      </div>
      <h1 className="offer__name">{product.shortName}</h1>
      <p className="offer__line">{line}</p>
      <p className="offer__avail">{availability}</p>

      {paused ? (
        <div className="offer__paused" role="status">
          Oferta pausada. A vendedora não está recebendo novos contatos por este link.
        </div>
      ) : sent ? (
        <div className="offer__chat" role="status" aria-live="polite">
          <p className="offer__chat-to">Mensagem pronta para {sellerName}</p>
          <p className="offer__bubble">{message}</p>
          <p className="offer__origin">
            Origem identificada: {offer.partnerName} · {offer.channel === 'status' ? 'Status' : 'Balcão'} · Ref. {offer.ref}
          </p>
          {!canChat && <p className="offer__origin">A vendedora ainda não cadastrou o WhatsApp. Envie a mensagem pelo contato que você já tem.</p>}
        </div>
      ) : (
        <button type="button" className="offer__cta" onClick={openWhatsApp}>
          Chamar {sellerName} no WhatsApp
        </button>
      )}
      <p className="offer__foot">Você conversa direto com a vendedora. Nenhum dado é pedido nesta página.</p>
    </main>
  )
}

/** Moldura de celular para a prévia na mesma tela (localhost). */
export function PhonePreview({ token, onClose }: { token: string; onClose: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useModalFocus(rootRef, onClose, '.offer__cta')
  return (
    <div ref={rootRef} className="phone-backdrop" role="dialog" aria-modal="true" aria-label="Prévia da página da oferta" onClick={onClose}>
      <div className="phone" onClick={(e) => e.stopPropagation()}>
        <div className="phone__notch" aria-hidden="true" />
        <div className="phone__screen">
          <OfferPage token={token} preview />
        </div>
      </div>
      <button type="button" className="btn-ghost phone-close" onClick={onClose}>
        Fechar prévia
      </button>
    </div>
  )
}
