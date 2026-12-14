import { useEffect, useState } from 'react'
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
 * Prévia vertical da proposta (seção 1, 49–65 s):
 * foto do frasco, nome do salão e convite aparecem juntos. Depois do aceite, entra o QR.
 */
export function StoryStage({ product, partner, saleMode, campaign, active, counterUrl, reduced }: Props) {
  const sellerName = useOps((s) => s.sellerName)
  const stock = useOps((s) => s.stock[product.id] ?? 0)
  const [src, setSrc] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    let url: string | undefined
    // Agrupa a digitação do nome antes de desenhar um novo Story de 1080 × 1920.
    const timer = setTimeout(async () => {
      const { line, availability } = offerLine(product, saleMode, stock)
      const canvas = await renderStory({ partnerName: partner.name, product, line, availability, sellerName, proposal: !active })
      if (!alive) return
      canvas.toBlob((blob) => {
        if (!alive || !blob) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
    }, 200)
    return () => {
      alive = false
      clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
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
        initial={{ opacity: 0, scale: reduced ? 1 : 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduced ? 0 : 0.22 }}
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
