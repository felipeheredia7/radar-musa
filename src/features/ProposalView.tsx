import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { Product, Scenario } from '../data/scenarios/types'
import type { Business } from '../providers/types'
import { approachText, buildCampaign, demoBaseUrl, offerLine, offerUrl, type Campaign } from '../engine/campaign'
import { funnel, addEvents, emptyLog } from '../engine/events'
import { useOps } from '../state/ops'
import { SEGMENT_LABEL } from '../map/segments'
import { downloadCanvas, renderCounter, renderStory } from '../pieces/render'
import { addDays } from '../engine/dates'
import { DEMO_TODAY } from '../data/scenarios/history'

const STATUS_LABEL: Record<string, string> = {
  novo: 'Novo',
  reservado: 'Reservado para você',
  abordado: 'Abordado',
  retorno: 'Retorno agendado',
  aceitou: 'Aceitou',
  ativo: 'Parceria ativa',
  pausado: 'Pausado',
  recusou: 'Recusou',
}

interface Props {
  scenario: Scenario
  product: Product
  partner: Business
  saleMode: 'estoque' | 'afiliada'
  onSaleMode: (m: 'estoque' | 'afiliada') => void
  onBack: () => void
  onClose: () => void
  preview?: ReactNode
  onTestAsCustomer: (token: string) => void
}

/** Proposta, registro do aceite e kit de divulgação. */
export function ProposalView({ product, partner, saleMode, onSaleMode, onBack, onClose, onTestAsCustomer, preview }: Props) {
  const ops = useOps()
  // Guarda o local para a fila de Hoje e a página da oferta.
  const remember = ops.remember
  useEffect(() => remember(partner), [remember, partner])
  const status = ops.partners[partner.id]?.status ?? 'novo'
  const campaign: Campaign | undefined = ops.campaigns.find((c) => c.partnerId === partner.id && c.productId === product.id)
  const active = !!campaign && (status === 'ativo' || status === 'aceitou')

  // Texto gerado para a vendedora revisar; volta ao modelo se produto ou modalidade mudarem.
  const generated = approachText(ops.sellerName, product, partner, saleMode)
  const [text, setText] = useState(generated)
  const [lastGenerated, setLastGenerated] = useState(generated)
  if (generated !== lastGenerated) {
    setLastGenerated(generated)
    setText(generated)
  }
  const [toast, setToast] = useState<string | null>(null)
  const [fuDay, setFuDay] = useState(addDays(DEMO_TODAY, 1))
  const [fuNote, setFuNote] = useState('')
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(t)
  }, [toast])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setToast('Abordagem copiada. Revise e envie pelo canal comercial.')
    } catch {
      setToast('Não foi possível copiar. Selecione o texto e copie.')
      return
    }
    if (status === 'novo' || status === 'reservado') ops.setStatus(partner.id, 'abordado', 'Abordagem copiada')
  }

  const simulateAccept = () => {
    if (status === 'novo' || status === 'reservado') ops.setStatus(partner.id, 'abordado')
    ops.setStatus(partner.id, 'aceitou', 'Aceitou o uso do nome e da oferta')
    const c = buildCampaign({
      accountId: ops.accountId,
      partner,
      product,
      saleMode,
      now: new Date().toISOString(),
    })
    ops.upsertCampaign(c)
    ops.setStatus(partner.id, 'ativo', 'Campanha criada')
    // O botão some com o aceite: o foco segue para o kit que acabou de aparecer.
    setTimeout(() => document.querySelector<HTMLElement>('.kit button')?.focus(), 60)
  }

  const base = demoBaseUrl()
  const statusUrl = campaign ? offerUrl(base, campaign.tokens.status) : ''
  const counterUrl = campaign ? offerUrl(base, campaign.tokens.balcao) : ''
  const short = (u: string) => u.replace(/^https?:\/\//, '')

  const downloadStory = async () => {
    const { line, availability } = offerLine(product, saleMode, ops.stock[product.id] ?? 0)
    const c = await renderStory({ partnerName: partner.name, product, line, availability, sellerName: ops.sellerName, proposal: !active })
    downloadCanvas(c, `story-${slug(partner.name)}-${slug(product.shortName)}-demo.png`)
    if (campaign && active) ops.markKit(campaign.id)
  }
  const downloadCounter = async () => {
    if (!campaign) return
    const c = await renderCounter({ partnerName: partner.name, productName: product.shortName, url: counterUrl, shortUrl: short(counterUrl), ref: campaign.ref })
    downloadCanvas(c, `balcao-${slug(partner.name)}-${slug(product.shortName)}-demo.png`)
  }
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(statusUrl)
      setToast('Link do Status copiado.')
    } catch {
      setToast('Selecione o link do Status para copiar.')
    }
  }

  return (
    <div className="panel-step proposal">
      <div className="panel-head">
        <button type="button" className="panel-back" onClick={onBack}>
          ← Voltar à lista
        </button>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel">
          ×
        </button>
      </div>

      <div>
        <h2 className="proposal__title">
          {active ? 'Kit de divulgação de' : 'Proposta para'} <span>{partner.name}</span>
        </h2>
        <p className="proposal__sub">
          {SEGMENT_LABEL[partner.segment]} · {product.shortName} · {saleMode === 'estoque' ? 'Estoque local' : 'Afiliada'}
        </p>
        <span className={`status-chip is-${status}`}>{STATUS_LABEL[status]}</span>
      </div>

      {saleMode === 'estoque' && (ops.stock[product.id] ?? 0) === 0 && (
        <div className="stock-warn" role="status">
          <p>Sem estoque local de {product.shortName}. A peça não promete pronta entrega e orienta consultar disponibilidade.</p>
          <button type="button" className="btn-ghost" onClick={() => onSaleMode('afiliada')}>
            Vender como afiliada
          </button>
        </div>
      )}

      {!active && (
        <>
          <label className="proposal__seller">
            Seu nome na abordagem e na arte
            <input
              type="text"
              value={ops.sellerName}
              maxLength={40}
              autoComplete="given-name"
              placeholder="Como os clientes te chamam"
              onChange={(e) => ops.setSellerName(e.target.value)}
            />
          </label>
          <label className="proposal__seller">
            Seu WhatsApp com DDD (a página da oferta abre a conversa com você)
            <input
              type="tel"
              inputMode="numeric"
              value={ops.sellerPhone}
              autoComplete="tel-national"
              placeholder="51999998888"
              onChange={(e) => ops.setSellerPhone(e.target.value)}
            />
          </label>
          <div className="proposal__box">
            <label className="proposal__label" htmlFor="approach">
              Texto da abordagem
            </label>
            <textarea id="approach" className="proposal__text" value={text} onChange={(e) => setText(e.target.value)} rows={7} />
          </div>
          <div className="proposal__actions proposal__actions--main">
            <button type="button" className="btn-gold" onClick={copy}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
              </svg>
              Copiar abordagem
            </button>
            <button type="button" className="btn-ghost" onClick={simulateAccept}>
              O local aceitou
            </button>
          </div>
          <details className="more answer" open={status === 'retorno' || undefined}>
            <summary>Registrar resposta do local</summary>
            <div className="answer__row">
              <label>
                Retomar em
                <input type="date" value={fuDay} min={DEMO_TODAY} onChange={(e) => setFuDay(e.target.value)} />
              </label>
              <label className="answer__note">
                O que ficou combinado
                <input type="text" value={fuNote} maxLength={80} onChange={(e) => setFuNote(e.target.value)} />
              </label>
            </div>
            <div className="proposal__actions">
              <button
                type="button"
                className="btn-ghost"
                disabled={!fuDay}
                onClick={() => {
                  ops.scheduleFollowUp(partner.id, fuDay, fuNote.trim() || 'Retorno combinado')
                  setToast(`Retorno marcado para ${fuDay.slice(8, 10)}/${fuDay.slice(5, 7)}. Sai da fila até lá.`)
                }}
              >
                Marcar retorno
              </button>
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  ops.refuse(partner.id, 'Recusou ou pediu para não ser contatado')
                  setToast('Registrado. Este local não volta às sugestões.')
                }}
              >
                Recusou
              </button>
            </div>
            {status === 'retorno' && ops.partners[partner.id]?.followUp && (
              <p className="proposal__note">
                Retorno combinado para {ops.partners[partner.id]!.followUp!.split('-').reverse().join('/')}: {ops.partners[partner.id]!.followUpNote}
              </p>
            )}
          </details>
        </>
      )}

      {active && campaign && (
        <motion.div className="kit" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <div className="kit__row">
            <button type="button" className="btn-gold" onClick={downloadStory}>
              Baixar Story (PNG)
            </button>
            <button type="button" className="btn-ghost" onClick={downloadCounter}>
              Baixar QR de balcão
            </button>
          </div>
          <div className="kit__link">
            <span className="kit__label">Link para o Status</span>
            <code>{short(statusUrl)}</code>
            <button type="button" className="btn-ghost" onClick={copyLink}>
              Copiar link
            </button>
          </div>
          <div className="kit__link">
            <span className="kit__label">Referência na conversa</span>
            <code>Ref. {campaign.ref}</code>
          </div>
          <div className="kit__row">
            <button type="button" className="btn-gold" onClick={() => onTestAsCustomer(campaign.tokens.status)} disabled={campaign.status === 'pausada'}>
              Testar como cliente
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => ops.setCampaignStatus(campaign.id, campaign.status === 'ativa' ? 'pausada' : 'ativa')}
            >
              {campaign.status === 'ativa' ? 'Pausar oferta' : 'Reativar oferta'}
            </button>
          </div>
          <CampaignResults campaignId={campaign.id} />
        </motion.div>
      )}

      {preview}
      <AnimatePresence>
        {toast && (
          <motion.p className="toast" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {toast}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

function CampaignResults({ campaignId }: { campaignId: string }) {
  const events = useOps((s) => s.events)
  const accountId = useOps((s) => s.accountId)
  const counts = useMemo(() => {
    const log = addEvents(emptyLog(), events.map((e) => ({ ...e, isPreview: false })))
    return funnel(log, { accountId, window: { from: '2000-01-01', to: '2999-12-31' } }, { campaignId })
  }, [campaignId, events, accountId])
  return (
    <dl className="kit__counts" aria-label="Resultados de teste desta campanha">
      <div>
        <dt>Visualizações</dt>
        <dd>{counts.views}</dd>
      </div>
      <div>
        <dt>Cliques no WhatsApp</dt>
        <dd>{counts.clicks}</dd>
      </div>
      <div>
        <dt>Pedidos</dt>
        <dd>{counts.paidOrders}</dd>
      </div>
    </dl>
  )
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
