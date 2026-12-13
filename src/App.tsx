import { useCallback, useMemo, useRef, useState } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import { motion, AnimatePresence, MotionConfig } from 'motion/react'
import { GlobeMap, type GlobeFrame } from './map/GlobeMap'
import { Orbit } from './map/Orbit'
import { GlobeHalo, GlobeShade } from './map/GlobeLight'
import { Sweep } from './map/Sweep'
import { addOutlineLayers, flightDuration, flyToTarget, revealOutline, setOutline, targetFor, type CameraTarget } from './map/flight'
import { Brand } from './components/Brand'
import { DemoBadge } from './components/DemoBadge'
import { CitySearch } from './components/CitySearch'
import { ProcessSteps } from './components/ProcessSteps'
import { ListFallback } from './components/ListFallback'
import { LocalView } from './features/LocalView'
import { useLocal } from './state/local'
import { LIVE_PLACES, isSceneDistrict } from './providers/overture'
import { useOps } from './state/ops'
import { loadDistricts, territoryCache } from './providers/territory'
import { demoSearchMetrics } from './providers/demo'
import { LIVE_SEARCH, googleAdsMetrics, hasKeywords, liveError, useLiveScenario, type PlacesShown } from './providers/googleAds'
import { scenarios } from './data/scenarios'
import type { AreaFeature, Municipality } from './providers/types'
import { useRadar } from './state/store'
import { useReducedMotion } from './hooks/useReducedMotion'
import './styles/opening.css'
import './styles/arrival.css'
import './styles/local.css'

const LEFT_INSET = 0.36 // 36% da largura reservados à pergunta (seção 3)
const GLOBE_CENTER: [number, number] = [-53, -16]
const params = new URLSearchParams(location.search)
const FORCE_LIST = params.get('modo') === 'lista'
// A partir da segunda visita, o app abre direto em Hoje, na região salva (seção 1).
const RETURNING = !FORCE_LIST && useRadar.getState().visits > 0 && !!useRadar.getState().cityCode

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function App() {
  const mapRef = useRef<MlMap | null>(null)
  const [frame, setFrame] = useState<GlobeFrame | null>(null)
  const [noWebGL, setNoWebGL] = useState(false)
  const reduced = useReducedMotion()

  const { scenarioId, cityCode, phase, steps, setCity, setPhase, startSteps, step, registerVisit } = useRadar()
  const scenario = scenarios[(params.get('cenario') as 'msa' | 'v1') ?? scenarioId] ?? scenarios[scenarioId]
  // Buscas do Google Ads pela rota local do servidor; ?buscas=demo volta às sintéticas.
  const metrics = useMemo(
    () => (LIVE_SEARCH && hasKeywords(scenario) ? googleAdsMetrics(scenario, (c) => territoryCache.getMunicipality(c)) : demoSearchMetrics(scenario)),
    [scenario],
  )
  const city = cityCode ? (territoryCache.getMunicipality(cityCode) ?? null) : null
  const view = useLiveScenario(scenario, city)
  const shownDistrict = useLocal((s) => (s.step === 'partners' || s.step === 'proposal' ? s.district : null))
  // Locais fictícios só existem no bairro da cena; fora dele, locais reais (Overture) ou nenhum.
  const placesShown: PlacesShown =
    !city || !shownDistrict ? (city && scenario.scene?.cityCode === city.code && !shownDistrict ? 'fictional' : 'none')
    : isSceneDistrict(scenario, city.code, shownDistrict) ? 'fictional'
    : LIVE_PLACES ? 'real' : 'none'

  // Sequência em andamento: a varredura espera este sinal; "Pular" o dispara na hora.
  const run = useRef({ id: 0, skip: false, sweepDone: () => {}, target: null as CameraTarget | null })
  const [sweepAt, setSweepAt] = useState<{ x: number; y: number } | null>(null)
  const [fading, setFading] = useState(false)
  const [mapReady, setMapReady] = useState<MlMap | null>(null)
  const [entering, setEntering] = useState(RETURNING)
  const [baseDown, setBaseDown] = useState(false)
  const [spinPaused, setSpinPaused] = useState(false)

  const onReady = useCallback((map: MlMap) => {
    mapRef.current = map
    addOutlineLayers(map)
    setMapReady(map)
    if (RETURNING) void exploreRef.current(undefined, { quiet: true })
  }, [])

  const explore = async (override?: Municipality, opts: { quiet?: boolean } = {}) => {
    const map = mapRef.current
    const code = override?.code ?? useRadar.getState().cityCode
    const city = code ? territoryCache.getMunicipality(code) : undefined
    if (!map || !city) return
    const id = ++run.current.id
    run.current.skip = !!opts.quiet
    run.current.target = null
    const alive = () => run.current.id === id
    useLocal.getState().reset()
    startSteps()
    setPhase(opts.quiet ? 'flying' : 'sweep')

    step({ id: 'city', label: `${city.name} · ${city.uf}`, status: 'done' })

    // 1. Contorno oficial (cache local ou API de Malhas do IBGE).
    step({ id: 'outline', label: 'Contorno da cidade', status: 'running' })
    // Os bairros da cidade carregam junto com o contorno: chegam antes do pouso da câmera.
    const [outline] = (await Promise.all([territoryCache.getOutline(city.code), loadDistricts(city.code)])) as [AreaFeature | undefined, unknown]
    if (!alive()) return
    if (!outline) {
      step({ id: 'outline', label: 'Contorno indisponível', detail: 'Sem conexão agora. Tente de novo ou use a lista.', status: 'warn' })
      setPhase('globe')
      setEntering(false)
      return
    }
    step({ id: 'outline', label: 'Contorno da cidade', status: 'done' })

    // 2. Buscas da cidade, pelo provedor ativo (demo agora; Google Ads no piloto).
    step({ id: 'search', label: 'Buscas por produto', detail: 'Analisando', status: 'running' })
    const productIds = scenario.products.map((p) => p.id)
    const readings = await metrics.getMetrics(city.code, productIds)
    if (!alive()) return
    const st = metrics.stamp()
    if (readings.some((r) => r.monthlyAverage != null)) {
      step({ id: 'search', label: `${productIds.length} produtos analisados`, detail: st.isDemo ? undefined : 'Buscas dos últimos 12 meses', status: 'done' })
    } else {
      const why = LIVE_SEARCH ? liveError(city.code) : null
      // Google fora do ar: cai para o cenário de demonstração, se ele cobre a cidade (o selo volta a "dados fictícios").
      const fallback = why ? await demoSearchMetrics(scenario).getMetrics(city.code, productIds) : []
      if (fallback.some((r) => r.monthlyAverage != null)) {
        step({ id: 'search', label: 'Buscas reais indisponíveis agora', detail: 'Mostrando números de demonstração', status: 'warn' })
      } else {
        step({ id: 'search', label: 'Buscas municipais indisponíveis', detail: 'Você ainda pode encontrar parceiros aqui.', status: 'warn' })
      }
    }

    // 3. Enquadramento final e varredura do ponteiro apontando para a cidade.
    // Margens do enquadramento final: barra da marca em cima, barra da cidade embaixo.
    const narrow = map.getContainer().clientWidth < 768
    const framing = narrow ? { top: 110, bottom: 190, left: 20, right: 20 } : { top: 100, bottom: 150, left: 100, right: 100 }
    const target = targetFor(map, outline, framing)
    if (!target) return
    run.current.target = target
    setOutline(map, outline)
    const [w, s, e, n] = target.bbox
    const p = map.project([(w + e) / 2, (s + n) / 2])
    if (!reduced && !run.current.skip && frame && frame.r > 0) {
      await new Promise<void>((resolve) => {
        run.current.sweepDone = resolve
        setSweepAt({ x: p.x, y: p.y })
      })
      setSweepAt(null)
      if (!alive()) return
    }

    // 4. Voo contínuo (ou transição breve com movimento reduzido).
    setPhase('flying')
    if (run.current.skip) {
      // "Pular" durante as etapas: vai direto.
    } else if (reduced) {
      setFading(true)
      await sleep(180)
      map.jumpTo({ center: target.center, zoom: target.zoom, padding: { left: 0, right: 0, top: 0, bottom: 0 } })
      setFading(false)
    } else {
      await flyToTarget(map, target, { duration: flightDuration(map.getZoom(), target.zoom) })
    }
    if (!alive()) return
    if (run.current.skip) map.jumpTo({ center: target.center, zoom: target.zoom, padding: { left: 0, right: 0, top: 0, bottom: 0 } })

    // 5. A câmera pousa e revela o contorno.
    await revealOutline(map, reduced || run.current.skip ? 0 : 900).done
    if (!alive()) return
    setPhase('city')
    registerVisit()
    if (opts.quiet) {
      useLocal.setState({ step: 'today' })
      setEntering(false)
    }
  }
  const exploreRef = useRef(explore)
  exploreRef.current = explore

  const skip = () => {
    const r = run.current
    r.skip = true
    r.sweepDone()
    setSweepAt(null)
    const map = mapRef.current
    if (map?.isMoving()) map.stop() // encerra o voo; a sequência termina no enquadramento final
  }

  const backToGlobe = () => {
    const map = mapRef.current
    if (!map) return
    run.current.id++
    useLocal.getState().reset()
    setOutline(map, null)
    startSteps()
    setPhase('globe')
    const w = map.getContainer().clientWidth
    const padding = { left: w < 768 ? 0 : Math.round(w * LEFT_INSET), right: 0, top: 0, bottom: 0 }
    if (reduced) map.jumpTo({ center: GLOBE_CENTER, zoom: 2.4, padding })
    else map.flyTo({ center: GLOBE_CENTER, zoom: 2.4, padding, duration: 2200, essential: true })
    // O GlobeMap reajusta o diâmetro do globo ao fim do movimento.
    map.once('moveend', () => window.dispatchEvent(new Event('radar:refit')))
  }

  // Reiniciar demonstração (seção 7): estado inicial, mesmo enquadramento, mesmos resultados.
  const resetDemo = () => {
    useOps.getState().reset()
    useLocal.getState().reset()
    useRadar.getState().resetDemo()
    setEntering(false)
    backToGlobe()
  }

  // "Voltar à demonstração de Porto Alegre" (seção 7).
  const goToDemoCity = () => {
    const poa = territoryCache.getMunicipality('4314902')
    if (!poa) return
    setCity(poa.code)
    useLocal.getState().reset()
    void explore(poa)
  }

  if (FORCE_LIST || noWebGL) {
    return <ListFallback scenario={scenario} initial={city} reason={noWebGL ? 'webgl' : 'escolha'} />
  }

  const busy = phase === 'sweep' || phase === 'flying'
  return (
    // Com movimento reduzido, as animações de interface deixam de deslocar elementos (só esmaecem).
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
    <div className={`app grain phase-${phase}${fading ? ' is-fading' : ''}`}>

      <header className="topbar">
        <Brand />
        <DemoBadge places={placesShown} />
      </header>
      {baseDown && (
        <p className="basemap-down" role="status">
          O mapa de fundo não carregou. O resto continua funcionando.{' '}
          <a href="?modo=lista">Ver em lista</a>
        </p>
      )}

      <AnimatePresence>
        {phase === 'globe' && !entering && (
          <motion.section
            className="opening"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24, transition: { duration: 0.25 } }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          >
            {/* A marca já está no topo: aqui vai um fato concreto sobre o que o radar lê. */}
            <p className="opening__eyebrow">
              {scenario.products.length} produtos Velmora{LIVE_SEARCH && hasKeywords(scenario) ? ' · buscas reais do Google' : ''}
            </p>
            <h1 className="opening__title">
              Onde vou
              <br />
              <span className="metal-text">vender hoje?</span>
            </h1>
            <p className="opening__lead">Escolha sua cidade. O radar mostra o que testar e quem pode divulgar para você.</p>
            <form
              className="opening__form"
              onSubmit={(e) => {
                e.preventDefault()
                void explore()
              }}
            >
              <CitySearch territory={territoryCache} value={city} onChange={(m: Municipality | null) => setCity(m?.code ?? null)} />
              <button className="btn-gold" type="submit" disabled={!city}>
                Explorar minha cidade
              </button>
              {steps.some((s) => s.status === 'warn') && <ProcessSteps steps={steps} />}
            </form>
            {!reduced && (
              <button type="button" className="globe-pause" aria-pressed={spinPaused} onClick={() => setSpinPaused((v) => !v)}>
                <span aria-hidden="true">{spinPaused ? '▶' : '❚❚'}</span>
                {spinPaused ? 'Girar o globo' : 'Pausar o globo'}
              </button>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {busy && !entering && (
          <motion.aside
            className="progress glass-wine"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12, transition: { duration: 0.3 } }}
            transition={{ duration: 0.35 }}
          >
            <ProcessSteps steps={steps} />
            <button type="button" className="btn-ghost progress__skip" onClick={skip}>
              Pular animação
            </button>
          </motion.aside>
        )}
      </AnimatePresence>

      {phase === 'city' && city && mapReady && (
        <LocalView
          map={mapReady}
          scenario={view}
          city={city}
          reduced={reduced}
          onBackToGlobe={backToGlobe}
          onGoToDemoCity={goToDemoCity}
          onReset={resetDemo}
        />
      )}

      {/* O mapa vem por último na ordem de foco: pergunta, busca e painéis primeiro. */}
      <div className="stage">
        {phase === 'globe' || phase === 'sweep' ? <GlobeHalo frame={frame} /> : null}
        <GlobeMap
          leftInset={LEFT_INSET}
          spinning={phase === 'globe' && !spinPaused}
          onReady={onReady}
          onFrame={setFrame}
          onWebGLMissing={() => setNoWebGL(true)}
          onBaseMapDown={() => setBaseDown(true)}
        />
        {phase === 'globe' || phase === 'sweep' ? <GlobeShade frame={frame} /> : null}
        {phase === 'globe' && !entering && <Orbit frame={frame} />}
        {sweepAt && frame && <Sweep frame={frame} target={sweepAt} onDone={() => run.current.sweepDone()} />}
      </div>
    </div>
    </MotionConfig>
  )
}
