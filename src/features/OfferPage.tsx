import { useEffect, useRef, useState } from 'react'
import { appScenario } from '../data/scenarios'
import { customerMessage, offerLine, type CampaignChannel } from '../engine/campaign'
import { useOps } from '../state/ops'
import { ProductArt } from '../components/ProductArt'
import { useModalFocus } from '../hooks/useModalFocus'

/**
 * Oferta pública mínima /p/{token} (seção 5). Abre sem login, mostra só campos de oferta
 * e leva a cliente a iniciar a conversa com a origem identificada.
 * Na demonstração, o envio real pelo WhatsApp fica desativado.
 */
export function OfferPage({ token, preview = false }: { token: string; preview?: boolean }) {
  const campaign = useOps((s) => s.campaigns.find((c) => c.tokens.status === token || c.tokens.balcao === token))
  const stock = useOps((s) => s.stock)
  const sellerName = useOps((s) => s.sellerName.trim()) || 'a revendedora'
  const sellerPhone = useOps((s) => s.sellerPhone)
  const record = useOps((s) => s.record)
  const [sent, setSent] = useState(false)
  const viewed = useRef(false)

  const scenario = appScenario
  const product = campaign && scenario.products.find((p) => p.id === campaign.productId)
  const known = useOps((s) => s.known)
  const partner = campaign ? known[campaign.partnerId] : undefined
  const channel: CampaignChannel | null = campaign ? (campaign.tokens.status === token ? 'status' : 'balcao') : null

  // Visualização conta uma vez por abertura; a prévia de teste fica fora das métricas.
  useEffect(() => {
    if (!campaign || viewed.current) return
    viewed.current = true
    record({
      key: `view:${token}:${Date.now()}`,
      accountId: campaign.accountId,
      stage: 'view',
      at: new Date().toISOString(),
      productId: campaign.productId,
      campaignId: campaign.id,
      partnerId: campaign.partnerId,
      channel,
      isPreview: preview,
    })
  }, [campaign, token, channel, preview, record])

  if (!campaign || !product || !partner) {
    return (
      <main className="offer offer--missing">
        <h1>Oferta não encontrada</h1>
        <p>Este link não corresponde a uma oferta ativa.</p>
      </main>
    )
  }

  const paused = campaign.status === 'pausada'
  const { line, availability } = offerLine(product, campaign.saleMode, stock[product.id] ?? 0)
  const message = customerMessage(product, partner, campaign.ref)

  const openWhatsApp = () => {
    record({
      key: `click:${token}:${Date.now()}`,
      accountId: campaign.accountId,
      stage: 'click',
      at: new Date().toISOString(),
      productId: campaign.productId,
      campaignId: campaign.id,
      partnerId: campaign.partnerId,
      channel,
      isPreview: preview,
    })
    setSent(true)
    // Abre a conversa real no WhatsApp da revendedora, com a mensagem e a referência da indicação.
    if (sellerPhone.length >= 10) window.open(`https://wa.me/55${sellerPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
  }

  return (
    <main className="offer">
      <p className="offer__eyebrow">Indicação de {partner.name}</p>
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
            Origem identificada: {partner.name} · {channel === 'status' ? 'Status' : 'Balcão'} · Ref. {campaign.ref}
          </p>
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
