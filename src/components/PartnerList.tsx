import { AnimatePresence, motion } from 'motion/react'
import type { Product } from '../data/scenarios/types'
import type { Candidate } from '../engine/partners'
import type { Business } from '../providers/types'
import { whyApproach, type SaleModeKey } from '../engine/pitch'
import { SEGMENT_ICON, SEGMENT_LABEL } from '../map/segments'

interface Props {
  product: Product
  district: string
  candidates: Candidate[]
  selectedId: string | null
  saleMode: SaleModeKey
  onSelect: (id: string | null) => void
  onPropose: (id: string) => void
  statusLabel: (id: string) => string | null
  cityName?: string
}

const mapsLink = (b: Business, city?: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([b.name, b.districtName, city].filter(Boolean).join(', '))}`

/**
 * Lista sincronizada com o mapa. Entra e sai no mesmo instante que os marcadores.
 * O cartão selecionado abre a ficha (seção 5, exemplo do Studio Aurora).
 */
export function PartnerList({ product, district, candidates, selectedId, saleMode, onSelect, onPropose, statusLabel, cityName }: Props) {
  return (
    <ul className="partners" aria-label={`Parceiros para ${product.shortName}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        {candidates.map((c, i) => {
          const b = c.business
          const open = b.id === selectedId
          return (
            <motion.li
              key={b.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, delay: 0.15 + i * 0.04 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className={`partner${open ? ' is-open' : ''}`}
            >
              <button
                type="button"
                className="partner__head"
                aria-expanded={open}
                aria-controls={`ficha-${b.id}`}
                onClick={() => onSelect(open ? null : b.id)}
              >
                <span className="partner__icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dangerouslySetInnerHTML={{ __html: SEGMENT_ICON[b.segment] }}
                  />
                </span>
                <span className="partner__name">{b.name}</span>
                <span className="partner__seg">
                  {SEGMENT_LABEL[b.segment]}
                  {statusLabel(b.id) && <span className="partner__status"> · {statusLabel(b.id)}</span>}
                </span>
                <svg className="partner__chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div
                    id={`ficha-${b.id}`}
                    className="ficha"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <div className="ficha__inner">
                      <p className="ficha__where">
                        {b.districtName ?? district} · <span>Dentro da sua área</span>
                      </p>
                      <div className="ficha__block">
                        <p className="ficha__kicker">Por que abordar?</p>
                        <p className="ficha__why">{whyApproach(product, b, saleMode)}</p>
                      </div>
                      <div className="ficha__block">
                        <p className="ficha__kicker">Canal comercial</p>
                        <p className="ficha__channel">{b.commercialChannel ?? 'Sem canal verificado. Melhor planejar uma visita.'}</p>
                      </div>
                      <div className="ficha__actions">
                        <button type="button" className="btn-gold" onClick={() => onPropose(b.id)}>
                          {c.action === 'visit' ? 'Planejar visita' : 'Montar proposta'}
                          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M5 12h14M13 6l6 6-6 6" />
                          </svg>
                        </button>
                        {/* Só um link: o app não lê nada do Google Maps. Locais fictícios não têm endereço para conferir. */}
                        {!b.isDemo && (
                          <a className="btn-ghost" href={mapsLink(b, cityName)} target="_blank" rel="noopener noreferrer">
                            Conferir no Google Maps
                          </a>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}
