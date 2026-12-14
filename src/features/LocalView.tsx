import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { Map as MlMap, PaddingOptions } from 'maplibre-gl'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { Scenario } from '../data/scenarios'
import type { AreaFeature, Business, Municipality } from '../providers/types'
import { analyzeCity } from '../engine/analysis'
import { explainProduct } from '../engine/explain'
import { fmtInt, fmtWindow } from '../engine/format'
import { isCompatible, partnerCountByProduct, rankCandidates } from '../engine/partners'
import { countByDistrict, placesProvider, useCityPlaces } from '../providers/overture'
import { DistrictPicker } from '../components/DistrictPicker'
import { areaName, normalize, useDistricts } from '../providers/territory'
import { useLocal } from '../state/local'
import { useNarrow, useInlinePreview } from '../hooks/useNarrow'
import { addDistrictLayers, flyToDistrict, setDistrict } from '../map/district'
import { BusinessMarkers } from '../map/BusinessMarkers'
import { Panel } from '../components/Panel'
import { ProductFooter } from '../components/ProductFooter'
import { PartnerList } from '../components/PartnerList'
import { RankingList } from '../components/RankingList'
import { ProposalView } from './ProposalView'
import { StoryStage } from './StoryStage'
import { PhonePreview } from './OfferPage'
import { useOps } from '../state/ops'
import { demoBaseUrl, offerUrl } from '../engine/campaign'
import { TodayView } from './TodayView'
import { CustomersView } from './CustomersView'
import { WeeklyStory } from './WeeklyStory'
import { useCustomers } from './useCustomers'
import type { WeeklyInput } from '../pieces/render'
import { buildToday, nextAction, segmentNounPlural, type NextAction, type TodayTask } from '../engine/today'
import { addDays } from '../engine/dates'
import { DEMO_TODAY } from '../data/scenarios/history'
import type { DemoBusiness } from '../data/scenarios/types'
import { addCustomerLayers, fitCustomerAreas, setCustomerAreas, type CustomerArea } from '../map/customers'
import { targetFor } from '../map/flight'
import { geometryBBox } from '../map/geo'
import type { PartnerStatus } from '../engine/partners'

interface Props {
  map: MlMap
  scenario: Scenario
  city: Municipality
  cityOutline: AreaFeature
  reduced: boolean
  onBackToGlobe: () => void
  onReset: () => void
}

const TODAY_LABEL = new Date(`${DEMO_TODAY}T12:00:00-03:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' })
const TOMORROW_LABEL = new Date(`${addDays(DEMO_TODAY, 1)}T12:00:00-03:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' })
const ddmmyyyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const STATUS_SHORT: Partial<Record<PartnerStatus, string>> = {
  ativo: 'Parceria ativa',
  aceitou: 'Aceitou',
  abordado: 'Abordado',
  reservado: 'Reservado para você',
  retorno: 'Retorno agendado',
  recusou: 'Recusou',
  pausado: 'Pausado',
}


/**
 * Vista local (seções 1, 4 e 5): o mapa domina a tela, produtos embaixo, detalhes na gaveta.
 * O centro da experiência: trocar o produto sem mexer na câmera.
 */
const MAX_PARTNERS = 12

export function LocalView({ map, scenario, city, cityOutline, reduced, onBackToGlobe, onReset }: Props) {
  const narrow = useNarrow()
  const inlinePreview = useInlinePreview()
  const { step, productId, district, businessId, saleMode, onlyNew, open, close, selectProduct, selectDistrict, showPartners, openProposal, selectBusiness, setSaleMode } =
    useLocal()
  const partnersState = useOps((s) => s.partners)
  const campaigns = useOps((s) => s.campaigns)
  const requests = useOps((s) => s.requests)
  const kitDelivered = useOps((s) => s.kitDelivered)
  const origin = useOps((s) => s.origin)
  const stock = useOps((s) => s.stock)
  const sellerName = useOps((s) => s.sellerName)
  const [weekly, setWeekly] = useState(false)
  // Prévia da fila do dia seguinte: mostra que retornos marcados e recusas são respeitados.
  const [tomorrow, setTomorrow] = useState(false)
  const queueDay = tomorrow ? addDays(DEMO_TODAY, 1) : DEMO_TODAY
  const [phoneToken, setPhoneToken] = useState<string | null>(null)
  const onTalk = step === 'partners' || step === 'proposal'

  const analysis = useMemo(() => analyzeCity(scenario, city.code), [scenario, city.code])
  // Locais reais do Overture Places para qualquer bairro.
  const places = useMemo(() => placesProvider(), [])
  const districts = useDistricts(city.code)
  const districtNames = useMemo(
    () => (districts?.features ?? []).map((f) => String(f.properties?.name)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [districts],
  )
  const product = scenario.products.find((p) => p.id === productId) ?? null
  const leaderId = analysis?.ranking.leaderId ?? scenario.products[0]?.id

  // Negócios do bairro escolhido (todos os segmentos), carregados uma vez por bairro.
  const [loaded, setLoaded] = useState<{ district: string; list: Business[] } | null>(null)
  const businesses = useMemo(() => loaded?.district === district ? loaded.list : [], [loaded, district])
  useEffect(() => {
    if (!district) return
    const ctrl = new AbortController()
    places
      .findBusinesses({ kind: 'district', municipalityCode: city.code, districtName: district }, [], ctrl.signal)
      .then((list) => !ctrl.signal.aborted && setLoaded({ district, list }))
    return () => ctrl.abort() // troca rápida de bairro ignora a resposta antiga
  }, [district, city.code, places])

  const partnerCounts = useMemo(
    () => (district ? partnerCountByProduct(scenario.products, businesses) : null),
    [district, businesses, scenario.products],
  )
  const statusMap = useMemo(() => Object.fromEntries(Object.entries(partnersState).map(([id, r]) => [id, r.status])) as Record<string, PartnerStatus>, [partnersState])
  const allCandidates = useMemo(() => {
    if (!product) return []
    if (!onlyNew) return rankCandidates(product, businesses)
    return rankCandidates(product, businesses, { status: statusMap }).filter((c) => ['novo', 'reservado'].includes(statusMap[c.business.id] ?? 'novo'))
  }, [product, businesses, onlyNew, statusMap])
  // Bairros reais podem ter dezenas de locais: a lista e o mapa mostram os mais indicados.
  const candidates = useMemo(() => {
    const list = allCandidates.slice(0, MAX_PARTNERS)
    const chosen = allCandidates.find((c) => c.business.id === businessId)
    if (chosen && !list.includes(chosen)) list[list.length - 1] = chosen
    return list
  }, [allCandidates, businessId])


  // Área útil da câmera: desconta gaveta (direita) ou folha (embaixo) e o rodapé de produtos.
  const [panelSize, setPanelSize] = useState({ right: 0, bottom: 0, top: 0 })
  const footerRef = useRef<HTMLDivElement>(null)
  const onPanelSize = useCallback((s: typeof panelSize) => {
    setPanelSize((old) => old.right === s.right && old.bottom === s.bottom && old.top === s.top ? old : s)
  }, [])
  const [footerH, setFooterH] = useState(0)
  useEffect(() => {
    const el = footerRef.current
    if (!el || narrow) {
      setFooterH(0)
      return
    }
    const ro = new ResizeObserver(() => setFooterH(el.offsetHeight + 24))
    ro.observe(el)
    return () => ro.disconnect()
  }, [narrow, step])
  const padding = useCallback((): Required<PaddingOptions> => {
    const { clientHeight: h, clientWidth: w } = map.getContainer()
    const top = Math.min(panelSize.top, Math.max(0, h - 144))
    return {
      top,
      left: narrow ? 0 : 16,
      right: Math.min(panelSize.right, Math.max(0, w - 180)),
      bottom: Math.min(Math.max(panelSize.bottom, footerH), Math.max(0, h - top - 80)),
    }
  }, [map, narrow, panelSize, footerH])

  // Mantém o contorno inteiro entre a navegação e os produtos.
  // Só reage quando a área útil muda de fato: trocar de produto ou de etapa não mexe na câmera.
  const applied = useRef('')
  useEffect(() => {
    if (step === 'closed') {
      const bar = document.querySelector<HTMLElement>('.city-bar')
      if (!bar) return
      const container = map.getContainer()
      let previous = ''
      const fitCity = () => {
        const w = container.clientWidth
        const h = container.clientHeight
        const key = [w, h, bar.offsetTop].join(',')
        if (previous === key) return
        previous = key
        if (map.getCanvas().clientWidth !== w || map.getCanvas().clientHeight !== h) map.resize()
        const target = targetFor(map, cityOutline, { top: Math.min(88, h * 0.2), bottom: Math.min(h - bar.offsetTop + 12, h * 0.55), left: 24, right: 24 })
        if (target) map.easeTo({ center: target.center, zoom: target.zoom, padding: { top: 0, right: 0, bottom: 0, left: 0 }, duration: reduced ? 0 : 280 })
      }
      const ro = new ResizeObserver(fitCity)
      ro.observe(bar)
      ro.observe(container)
      applied.current = ''
      return () => ro.disconnect()
    }
    if (!panelSize.top || document.documentElement.hasAttribute('data-keyboard')) return
    const el = map.getContainer()
    // Durante uma rotação o ResizeObserver da folha pode preceder o do MapLibre.
    const canvas = map.getCanvas()
    if (canvas.clientWidth !== el.clientWidth || canvas.clientHeight !== el.clientHeight) map.resize()
    const p = padding()
    const key = JSON.stringify(p)
    if (key === applied.current) return
    applied.current = key
    // Margens simétricas para calcular o zoom. O deslocamento é aplicado uma vez no easeTo.
    const x = (p.left + p.right) / 2 + 12
    const y = (p.top + p.bottom) / 2 + 12
    const target = district ? null : targetFor(map, cityOutline, { top: y, bottom: y, left: x, right: x })
    map.easeTo({ ...(target && { center: target.center, zoom: target.zoom }), padding: p, duration: reduced ? 0 : 280, essential: true })
  }, [step, map, padding, reduced, panelSize, cityOutline, district])

  // Bairro no mapa.
  useEffect(() => {
    if (!map.getSource('district')) addDistrictLayers(map)
  }, [map])
  const districtFeature = useMemo(
    () =>
      (districts?.features.find((f) => normalize(String(f.properties?.name)) === normalize(district ?? '')) as
        | Feature<Polygon | MultiPolygon>
        | undefined) ?? null,
    [districts, district],
  )
  useEffect(() => {
    setDistrict(map, onTalk || step === 'today' ? districtFeature : null)
  }, [map, onTalk, step, districtFeature])

  const featureOf = useCallback(
    (name: string | null) =>
      (districts?.features.find((f) => normalize(String(f.properties?.name)) === normalize(name ?? '')) as Feature<Polygon | MultiPolygon> | undefined) ?? null,
    [districts],
  )
  // Fixa a área útil antes do voo: nenhum ajuste posterior interrompe a aproximação.
  const flyDistrict = (f: Feature<Polygon | MultiPolygon> | null) => {
    if (!f) return
    const p = padding()
    applied.current = JSON.stringify(p)
    map.setPadding(p)
    flyToDistrict(map, f, { top: 30, left: 30, right: 30, bottom: 30 }, reduced)
  }

  const findPartners = () => {
    if (!districtFeature) return
    showPartners()
    // Aproxima no bairro uma única vez; daqui em diante a câmera fica parada.
    flyDistrict(districtFeature)
  }

  // ───────── Minhas clientes ─────────
  // Locais reais já abordados, com os produtos compatíveis pelo segmento.
  const known = useOps((s) => s.known)
  const directory = useMemo<DemoBusiness[]>(
    () =>
      Object.values(known).map((b) => ({
        ...b,
        compatibleProducts: scenario.products.filter((p) => p.partnerSegments.some((x) => x.segment === b.segment)).map((p) => p.id),
      })),
    [known, scenario.products],
  )
  const [days, setDays] = useState<30 | 90>(30)
  const { window: custWindow, history, cells: shownCells, unknownRegion, historyFrom, districts: custDistricts } = useCustomers(scenario, city.code, days)
  const [custDistrict, setCustDistrict] = useState<string | null>(null)
  const cityPlaces = useCityPlaces(city.code)
  const placeCounts = useMemo(() => countByDistrict(cityPlaces, (product?.partnerSegments ?? []).map((s) => s.segment)), [cityPlaces, product])
  // Atalhos: bairro da cena, bairros das clientes e os com mais parceiros para o produto.
  const suggestedDistricts = useMemo(() => {
    const base = [...custDistricts]
    const top = [...placeCounts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)
    return [...new Set([...base, ...top])].slice(0, Math.max(4, new Set(base).size))
  }, [custDistricts, placeCounts])
  const activeCustDistrict = custDistrict && custDistricts.includes(custDistrict) ? custDistrict : (custDistricts[0] ?? null)

  /** Sugestão concreta a partir das compradoras do produto (células já protegidas). */
  const next: NextAction | null = useMemo(() => {
    if (!product) return null
    const top = [...product.partnerSegments].sort((a, b) => a.priority - b.priority)[0]?.segment
    const a = nextAction(shownCells, { product, segmentNoun: top ? segmentNounPlural[top] : 'locais', remaining: 1 })
    if (!a) return null
    const remaining = rankCandidates(product, directory.filter((b) => b.districtName === a.district), { status: statusMap }).filter((c) =>
      ['novo', 'reservado'].includes(statusMap[c.business.id] ?? 'novo'),
    ).length
    return remaining > 0 ? a : { ...a, cta: 'Ver outros produtos para este bairro' }
  }, [product, shownCells, directory, statusMap])

  const onNext = (a: NextAction) => {
    const f = featureOf(a.district)
    if (a.cta.startsWith('Ver outros')) {
      useLocal.setState({ step: 'recommend', district: a.district, businessId: null })
      return
    }
    useLocal.setState({ productId: a.productId, district: a.district, businessId: null })
    showPartners(true)
    flyDistrict(f)
  }

  // Camada no mapa: produto escolhido, por bairro. Some ao sair da etapa.
  useEffect(() => {
    addCustomerLayers(map)
  }, [map])
  const custProductId = productId ?? analysis?.ranking.leaderId ?? null
  const custAreas: CustomerArea[] = useMemo(() => {
    if (step !== 'customers' || !custProductId) return []
    return custDistricts
      .map((d) => {
        const feature = featureOf(d)
        const cell = shownCells.find((c) => c.district === d && c.productId === custProductId)
        return feature && cell ? { feature, district: d, buyers: cell.buyers, interested: cell.interested } : null
      })
      .filter((x): x is CustomerArea => !!x)
  }, [step, custProductId, custDistricts, shownCells, featureOf])
  useEffect(() => {
    setCustomerAreas(map, step === 'customers' ? custAreas : null)
  }, [map, step, custAreas])
  useEffect(() => () => setCustomerAreas(map, null), [map])
  // Enquadra os bairros com clientes uma vez ao entrar na etapa.
  const custFramed = useRef(false)
  useEffect(() => {
    if (step !== 'customers') {
      custFramed.current = false
      return
    }
    if (custFramed.current || !custDistricts.length) return
    custFramed.current = true
    const feats = custDistricts.map((d) => featureOf(d)).filter((f): f is Feature<Polygon | MultiPolygon> => !!f)
    const p = padding()
    applied.current = JSON.stringify(p)
    map.setPadding(p)
    fitCustomerAreas(map, feats.map((feature, i) => ({ feature, district: custDistricts[i], buyers: null, interested: null })), { top: 40, left: 40, right: 40, bottom: 40 }, reduced)
  }, [step, custDistricts, featureOf, map, padding, reduced])

  // ───────── Hoje ─────────
  useEffect(() => {
    if (step !== 'today') return
    if (!productId && leaderId) useLocal.setState({ productId: leaderId })
  }, [step, productId, leaderId])
  const tasks = useMemo(
    () =>
      buildToday({
        today: queueDay,
        requests,
        partners: partnersState,
        campaigns,
        kitDelivered,
        directory,
        areaBusinesses: businesses,
        product,
        products: scenario.products,
        origin,
      }),
    [queueDay, requests, partnersState, campaigns, kitDelivered, directory, businesses, product, scenario.products, origin],
  )

  // Em Hoje, o mapa mostra o bairro escolhido e só os locais sugeridos na fila.
  const visibleIds = useMemo(() => {
    if (step === 'today') return new Set(tasks.flatMap((t) => (t.kind === 'suggestion' ? [t.businessId] : [])))
    return new Set(onTalk ? candidates.map((c) => c.business.id) : [])
  }, [step, tasks, onTalk, candidates])

  const goProposal = (bid: string, pid: string) => {
    const b = businesses.find((x) => x.id === bid) ?? directory.find((x) => x.id === bid)
    if (!b) return
    useOps.getState().remember(b)
    useLocal.setState({ productId: pid, district: b.districtName, businessId: bid, step: 'proposal', onlyNew: false })
    flyDistrict(featureOf(b.districtName))
  }
  const openTask = (t: TodayTask) => {
    if (t.kind === 'suggestion') {
      if (!t.reserved) useOps.getState().reserve(t.businessId)
      goProposal(t.businessId, t.productId)
    } else if (t.kind === 'kit') goProposal(t.businessId, t.productId)
    else if (t.kind === 'followup') {
      const b = directory.find((x) => x.id === t.businessId)
      const pid = product && b?.compatibleProducts.includes(product.id) ? product.id : b?.compatibleProducts[0]
      if (pid) goProposal(t.businessId, pid)
    }
  }

  // Meu radar da semana: só cidade, produto e um dado comercial da própria aluna.
  const activePartnerships = Object.values(partnersState).filter((r) => r.status === 'ativo').length
  const weeklyInput: WeeklyInput | null = useMemo(() => {
    if (!cityOutline || cityOutline.properties?.code !== city.code) return null
    const [w, s, e, n] = geometryBBox(cityOutline.geometry)
    return {
      cityName: city.name,
      uf: city.uf,
      center: [(w + e) / 2, (s + n) / 2],
      outline: cityOutline.geometry as WeeklyInput['outline'],
      productName: product?.shortName ?? null,
      activePartnerships,
      sellerName,
    }
  }, [cityOutline, city, product, activePartnerships, sellerName])
  const closeWeekly = useCallback(() => setWeekly(false), [])

  const goStep = (to: 'today' | 'recommend' | 'customers') => {
    useLocal.setState((s) => ({ step: to, businessId: null, onlyNew: false, productId: s.productId ?? leaderId ?? null }))
  }

  const onSelectProduct = (id: string) => {
    const next = scenario.products.find((p) => p.id === id)!
    selectProduct(id, (bid) => {
      const b = businesses.find((x) => x.id === bid)
      return !!b && isCompatible(next, b)
    })
  }

  const proposalPartner = step === 'proposal' ? (businesses.find((b) => b.id === businessId) ?? directory.find((b) => b.id === businessId) ?? null) : null
  const proposalCampaign = proposalPartner && product ? campaigns.find((c) => c.partnerId === proposalPartner.id && c.productId === product.id) : undefined

  useEffect(() => () => setDistrict(map, null), [map])

  const explanation = product && analysis ? explainProduct(analysis, product.id, product.shortName, city.name) : null
  const metric = analysis?.products.find((p) => p.productId === productId)

  // A cada etapa, o foco vai para o título do painel: o leitor de tela anuncia onde a pessoa está.
  const focusKey = `${step}|${step === 'proposal' ? businessId : ''}`
  useEffect(() => {
    if (focusKey.startsWith('closed')) return
    const t = setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body && !document.activeElement.closest('.biz-marker, .product-footer, .local-nav'))
        return
      const h = document.querySelector<HTMLElement>('.panel-step h2')
      if (!h) return
      h.tabIndex = -1
      h.focus({ preventScroll: true })
    }, 120)
    return () => clearTimeout(t)
  }, [focusKey])

  const story = step === 'proposal' && product && proposalPartner && (
    <StoryStage
      key={proposalPartner.id + product.id}
      product={product}
      partner={proposalPartner}
      saleMode={saleMode}
      campaign={proposalCampaign}
      active={!!proposalCampaign && partnersState[proposalPartner.id]?.status === 'ativo'}
      counterUrl={proposalCampaign ? offerUrl(demoBaseUrl(), proposalCampaign.tokens.balcao) : null}
      reduced={reduced}
    />
  )

  // ───────── Barra inicial da cidade ─────────
  if (step === 'closed') {
    return (
      <motion.div
        className="city-bar glass-wine"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="city-bar__name">
          <strong>
            {city.name} · {city.uf}
          </strong>
        </div>
        <div className="city-bar__actions">
          {/* Ao pousar na cidade, o foco vai para a ação principal (quem usa teclado segue daqui). */}
          {/* oxlint-disable-next-line jsx-a11y/no-autofocus */}
          <button type="button" className="btn-gold" autoFocus onClick={() => leaderId && open(leaderId)}>
            O que testar
          </button>
          <button type="button" className="btn-ghost" onClick={() => goStep('today')}>
            Hoje
          </button>
          <button type="button" className="btn-ghost" onClick={() => goStep('customers')}>
            Minhas clientes
          </button>
          <button type="button" className="btn-ghost" onClick={onBackToGlobe}>
            Ver globo
          </button>
        </div>
      </motion.div>
    )
  }

  const footer = (
    <div ref={footerRef} className={narrow ? 'footer-in-sheet' : 'footer-dock'}>
      <ProductFooter
        products={scenario.products}
        analysis={analysis}
        cityName={city.name}
        selectedId={productId}
        partnerCounts={partnerCounts}
        district={district}
        featured={scenario.featured}
        onSelect={onSelectProduct}
      />
    </div>
  )

  return (
    <>
      <div className="local-top">
        <button type="button" className="btn-ghost local-top__city" onClick={onBackToGlobe} aria-label={`Trocar cidade. Atual: ${city.name}`}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.6" />
          </svg>
          <span>{city.name} · {city.uf}</span>
        </button>
        <a className="btn-ghost local-top__list" href={`${location.pathname}?modo=lista`}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1" />
          </svg>
          {narrow ? 'Lista' : 'Ver em lista'}
        </a>
        <nav className="local-nav" aria-label="Seções">
          {(
            [
              ['today', 'Hoje'],
              ['recommend', 'Explorar'],
              ['customers', 'Minhas clientes'],
            ] as const
          ).map(([k, label]) => {
            const on = k === 'recommend' ? ['recommend', 'partners', 'proposal'].includes(step) : step === k
            return (
              <button key={k} type="button" aria-current={on ? 'page' : undefined} className={on ? 'is-on' : undefined} onClick={() => goStep(k)}>
                {label}
                {k === 'today' && tasks.length > 0 && <span className="local-nav__count">{tasks.length}</span>}
              </button>
            )
          })}
        </nav>
        {step === 'partners' && district && (
          <span className="local-top__chip">
            <span aria-hidden="true" className="local-top__dot" /> {district}
          </span>
        )}
      </div>

      <BusinessMarkers
        map={map}
        businesses={businesses}
        visibleIds={visibleIds}
        selectedId={businessId}
        onSelect={(id) => useLocal.setState({ businessId: id, step: 'partners' })}
      />

      {!narrow && footer}

      {!inlinePreview && story}
      {phoneToken && <PhonePreview token={phoneToken} onClose={() => setPhoneToken(null)} />}
      {weekly && weeklyInput && <WeeklyStory input={weeklyInput} onClose={closeWeekly} />}

      <Panel narrow={narrow} label="Radar do bairro" header={narrow ? footer : undefined} onSize={onPanelSize} sectionKey={focusKey} selection={businessId}>
        {step === 'today' ? (
          <motion.div key="today" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
            <TodayView
              todayLabel={tomorrow ? TOMORROW_LABEL : TODAY_LABEL}
              tomorrow={tomorrow}
              onTomorrow={setTomorrow}
              tasks={tasks}
              product={product}
              district={district}
              districtNames={districtNames.length > 6 ? suggestedDistricts : districtNames}
              next={next && next.district === district ? next : null}
              onOpenTask={openTask}
              onResolveRequest={(id, sold) => useOps.getState().closeRequest(id, sold)}
              products={scenario.products}
              allDistricts={districtNames}
              onAddRequest={(pid, d, note) => useOps.getState().addRequest(pid, d, note)}
              onPickDistrict={(d) => selectDistrict(d)}
              onNext={onNext}
              onWeekly={() => setWeekly(true)}
              onReset={onReset}
              onClose={close}
            />
          </motion.div>
        ) : step === 'customers' ? (
          <motion.div key="customers" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
            <CustomersView
              products={scenario.products}
              cells={shownCells}
              days={days}
              windowLabel={`${ddmmyyyy(custWindow.from)} a ${ddmmyyyy(custWindow.to)}`}
              coverageNote={history.length && historyFrom > custWindow.from ? `histórico de exemplo desde ${ddmmyyyy(historyFrom)}` : null}
              unknownRegion={unknownRegion}
              district={activeCustDistrict}
              districtNames={custDistricts}
              productId={custProductId}
              hasHistory={custDistricts.length > 0}
              next={next}
              onDays={setDays}
              onDistrict={setCustDistrict}
              onProduct={onSelectProduct}
              onNext={onNext}
              onClose={close}
            />
          </motion.div>
        ) : step === 'proposal' && product && proposalPartner ? (
          <motion.div key="proposal" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
            <ProposalView
              scenario={scenario}
              product={product}
              partner={proposalPartner}
              saleMode={saleMode}
              onSaleMode={setSaleMode}
              onBack={() => useLocal.setState({ step: 'partners' })}
              onClose={close}
              onTestAsCustomer={setPhoneToken}
              preview={inlinePreview && story}
            />
          </motion.div>
        ) : step === 'recommend' ? (
          <motion.div key="rec" className="panel-step" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
            <div className="panel-head">
              <p className="panel-eyebrow">O que testar</p>
              <button type="button" className="panel-close" onClick={close} aria-label="Fechar painel">
                ×
              </button>
            </div>
            {product && (
              <section className="reco" aria-live="polite">
                <p className="reco__label">
                  Buscas em {city.name}
                  {analysis && <> · {fmtWindow(analysis.window.from, analysis.window.to)}</>}
                </p>
                <div className="reco__hero">
                  {product.image && <img className="reco__photo" src={`${import.meta.env.BASE_URL}${product.image}`} alt="" decoding="async" />}
                  <div className="reco__figures">
                    <h2 className="reco__name">{product.shortName}</h2>
                    {metric?.monthlyAverage != null ? (
                      <p className="reco__value">
                        <strong className="reco__num">{fmtInt(metric.monthlyAverage)}</strong>
                        <span>buscas por mês, em média</span>
                      </p>
                    ) : (
                      <p className="reco__value">Buscas municipais indisponíveis</p>
                    )}
                  </div>
                </div>
                {explanation && <p className="reco__why">{explanation}</p>}
              </section>
            )}

            <fieldset className="segmented">
              <legend>Forma de venda</legend>
              {(['estoque', 'afiliada'] as const).map((m) => (
                <label key={m} className={saleMode === m ? 'is-on' : undefined}>
                  <input type="radio" name="sale-mode" value={m} checked={saleMode === m} onChange={() => setSaleMode(m)} />
                  {m === 'estoque' ? 'Estoque local' : 'Afiliada'}
                </label>
              ))}
            </fieldset>

            {saleMode === 'estoque' && product && (
              <div className="stock-warn" role="status">
                {!stock[product.id] && <p>Sem {product.shortName} no estoque. Informe a quantidade ou venda como afiliada.</p>}
                <label className="stock-warn__units">
                  Unidades em mãos
                  <input
                    type="number"
                    min={0}
                    max={999}
                    inputMode="numeric"
                    key={product.id}
                    value={stock[product.id] || ''}
                    placeholder="0"
                    onChange={(e) => useOps.getState().setStock(product.id, Number(e.target.value) || 0)}
                  />
                </label>
                <button type="button" className="btn-ghost" onClick={() => setSaleMode('afiliada')}>
                  Vender como afiliada
                </button>
              </div>
            )}

            <div className="districts">
              <p className="districts__label">Onde divulgar</p>
              {districtNames.length ? (
                <DistrictPicker
                  names={districtNames}
                  suggested={suggestedDistricts}
                  value={district}
                  onChange={selectDistrict}
                  counts={placeCounts}
                  badge={district && partnerCounts && product ? `${partnerCounts[product.id]} ${partnerCounts[product.id] === 1 ? 'parceiro' : 'parceiros'}` : null}
                />
              ) : (
                <div className="empty">
                  <p>Ainda não temos os bairros de {city.name}.</p>
                </div>
              )}
            </div>

            <button type="button" className="btn-gold panel-cta" disabled={!district} onClick={findPartners}>
              Encontrar parceiros
            </button>

            <details className="more">
              <summary>Ver ranking completo</summary>
              <RankingList scenario={scenario} cityCode={city.code} cityName={city.name} selectedId={productId} onSelect={onSelectProduct} />
            </details>
          </motion.div>
        ) : (
          <motion.div key="partners" className="panel-step" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
            <div className="panel-head">
              <button
                type="button"
                className="panel-back"
                onClick={() => useLocal.setState({ step: onlyNew ? 'customers' : 'recommend', businessId: null, onlyNew: false })}
              >
                {onlyNew ? '← Minhas clientes' : '← Trocar bairro'}
              </button>
              <button type="button" className="panel-close" onClick={close} aria-label="Fechar painel">
                ×
              </button>
            </div>
            {product && district && (
              <>
                <h2 className="partners-title" aria-live="polite">
                  {allCandidates.length > candidates.length ? `${candidates.length} de ${allCandidates.length} lugares` : `${candidates.length} ${candidates.length === 1 ? 'lugar' : 'lugares'}`}
                  {onlyNew ? ' ainda não abordados' : ''} para {product.shortName}
                  <span> em {areaName(district, city.name)}</span>
                </h2>
                {candidates.length > 0 ? (
                  <PartnerList
                    product={product}
                    district={district}
                    candidates={candidates}
                    cityName={city.name}
                    selectedId={businessId}
                    saleMode={saleMode}
                    onSelect={selectBusiness}
                    onPropose={openProposal}
                    statusLabel={(id) => {
                      const st = partnersState[id]?.status
                      return st ? (STATUS_SHORT[st] ?? null) : null
                    }}
                  />
                ) : (
                  <div className="empty">
                    {businesses.length === 0 ? (
                      <p>Nenhum estabelecimento cadastrado em {areaName(district, city.name)} na base de locais.</p>
                    ) : (
                      <p>Nenhum estabelecimento compatível com {product.shortName} aqui. Tente outro produto.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </motion.div>
        )}
      </Panel>
    </>
  )
}
