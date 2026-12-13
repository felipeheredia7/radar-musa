import { useEffect, useLayoutEffect, useState } from 'react'
import { motion } from 'motion/react'
import type { Product } from '../data/scenarios/types'
import type { Business } from '../providers/types'
import { offerLine, type Campaign } from '../engine/campaign'
import { renderStory } from '../pieces/render'
import { useOps } from '../state/ops'

interface Props {
  product: Product
  partner: Business
  saleMode: 'estoque' | 'afiliada'
  campaign: Campaign | undefined
  active: boolean
  counterUrl: string | null
  reduced: boolean
}

/**
 * O marcador se expande numa prévia vertical (seção 1, 49–65 s):
 * foto do frasco, nome do salão e convite aparecem juntos. Depois do aceite, entra o QR.
 */
export function StoryStage({ product, partner, saleMode, campaign, active, counterUrl, reduced }: Props) {
  const sellerName = useOps((s) => s.sellerName)
  const stock = useOps((s) => s.stock[product.id] ?? 0)
  const [src, setSrc] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null)

  // Ponto de partida: o marcador do parceiro na tela.
  useLayoutEffect(() => {
    const pin = document.querySelector(`.biz-marker[data-id="${partner.id}"] .biz-marker__pin`)
    const stage = document.querySelector('.story-stage')
    if (!pin || !stage) return
    const a = pin.getBoundingClientRect()
    const b = stage.getBoundingClientRect()
    setOrigin({ x: a.x + a.width / 2 - (b.x + b.width / 2), y: a.y + a.height / 2 - (b.y + b.height / 2) })
  }, [partner.id])

  useEffect(() => {
    let alive = true
    const { line, availability } = offerLine(product, saleMode, stock)
    renderStory({ partnerName: partner.name, product, line, availability, sellerName, proposal: !active }).then((c) => {
      if (alive) setSrc(c.toDataURL('image/png'))
    })
    return () => {
      alive = false
    }
  }, [product, partner.name, saleMode, stock, sellerName, active])

  useEffect(() => {
    if (!counterUrl) return
    let alive = true
    void import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(counterUrl, { margin: 4, errorCorrectionLevel: 'M', color: { dark: '#080707', light: '#FFF7EE' }, width: 360 }),
      )
      .then((u) => alive && setQr(u))
    return () => {
      alive = false
    }
  }, [counterUrl])

  return (
    <div className="story-stage" aria-live="polite">
      <motion.figure
        className="story-card"
        initial={origin && !reduced ? { opacity: 0, x: origin.x, y: origin.y, scale: 0.08 } : { opacity: 0 }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        transition={{ duration: reduced ? 0.2 : 0.6, ease: [0.22, 1, 0.36, 1] }}
        key={`${partner.id}-${product.id}-${origin ? 'o' : 'n'}`}
      >
        {src ? <img src={src} alt={`Prévia do Story: ${product.shortName}, indicação de ${partner.name}`} /> : <div className="story-card__ph" />}
        <figcaption>{active ? 'Story 1080 × 1920 · pronto para baixar' : 'Prévia da proposta · 1080 × 1920'}</figcaption>
      </motion.figure>
      {active && campaign && qr && (
        <motion.figure
          className="qr-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.15 }}
        >
          <img src={qr} alt={`QR de balcão da campanha ${campaign.ref}`} />
          <figcaption>
            <strong>Balcão · Ref. {campaign.ref}</strong>
            <span>{counterUrl?.replace(/^https?:\/\//, '')}</span>
          </figcaption>
        </motion.figure>
      )}
    </div>
  )
}
