import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import { motion, AnimatePresence, MotionConfig } from 'motion/react'
import type { GlobeFrame } from './map/GlobeMap'
import { Orbit } from './map/Orbit'
import { GlobeHalo, GlobeShade } from './map/GlobeLight'
import { Sweep } from './map/Sweep'
import { addOutlineLayers, flightDuration, flyToTarget, revealOutline, setOutline, targetFor, type CameraTarget } from './map/flight'
import { Brand } from './components/Brand'
import { CitySearch } from './components/CitySearch'
import { ProcessSteps } from './components/ProcessSteps'
import { ListFallback } from './components/ListFallback'
import { useVisualViewport } from './hooks/useVisualViewport'
import { useLocal } from './state/local'
import { AccountContext } from './cloud/account'
import { loadDistricts, territoryCache } from './providers/territory'
import { googleAdsMetrics, useLiveScenario } from './providers/googleAds'
import { appScenario } from './data/scenarios'
import { useAuth } from './cloud/supabase'
import type { AreaFeature, Municipality } from './providers/types'
import { useRadar } from './state/store'
import { useReducedMotion } from './hooks/useReducedMotion'
import './styles/opening.css'
import './styles/arrival.css'
import './styles/local.css'

const GlobeMap = lazy(() => import('./map/GlobeMap').then((m) => ({ default: m.GlobeMap })))
const LocalView = lazy(() => import('./features/LocalView').then((m) => ({ default: m.LocalView })))

const LEFT_INSET = 0.36 // 36% da largura reservados à pergunta (seção 3)
const GLOBE_CENTER: [number, number] = [-53, -16]
const params = new URLSearchParams(location.search)
const FORCE_LIST = params.get('modo') === 'lista'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function App() {
  useVisualViewport()
  const mapRef = useRef<MlMap | null>(null)
  const [cityOutline, setCityOutline] = useState<AreaFeature | null>(null)
  const [frame, setFrame] = useState<GlobeFrame | null>(null)
  const [noWebGL, setNoWebGL] = useState(false)
  const reduced = useReducedMotion()

  const { cityCode, phase, steps, setCity, setPhase, startSteps, step, registerVisit } = useRadar()
  const scenario = appScenario
  // Buscas do Google Ads pela rota /api/buscas do servidor.
  const metrics = useMemo(() => googleAdsMetrics(scenario, (c) => territoryCache.getMunicipality(c)), [scenario])
  const city = cityCode ? (territoryCache.getMunicipality(cityCode) ?? null) : null
  const view = useLiveScenario(scenario, city)

  // Sequência em andamento: a varredura espera este sinal; "Pular" o dispara na hora.
  const run = useRef({ id: 0, skip: false, sweepDone: () => {}, target: null as CameraTarget | null })
  const finishSweep = useCallback(() => run.current.sweepDone(), [])
  const [sweepAt, setSweepAt] = useState<{ x: number; y: number } | null>(null)
  const [fading, setFading] = useState(false)
  const [mapReady, setMapReady] = useState<MlMap | null>(null)
  const [entering, setEntering] = useState(() => !FORCE_LIST && !!city && useRadar.getState().visits > 0)
  const [baseDown, setBaseDown] = useState(false)
  const [spinPaused, setSpinPaused] = useState(false)

  const explore = async (override?: Municipality, opts: { quiet?: boolean } = {}) => {
    const map = mapRef.current
    const code = override?.code ?? useRadar.getState().cityCode
    const city = code ? territoryCache.getMunicipality(code) : undefined
    if (!map || !city || useRadar.getState().phase !== 'globe') return
    void import('./features/LocalView')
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

    // 2. Buscas da cidade no Google Ads.
    step({ id: 'search', label: 'Buscas por produto', detail: 'Analisando', status: 'running' })
    const productIds = scenario.products.map((p) => p.id)
    const readings = await metrics.getMetrics(city.code, productIds)
    if (!alive()) return
    const st = metrics.stamp()
    if (readings.some((r) => r.monthlyAverage != null)) {
      step({ id: 'search', label: `${productIds.length} produtos analisados`, detail: st.isDemo ? undefined : 'Buscas dos últimos 12 meses', status: 'done' })
    } else {
      step({ id: 'search', label: 'Buscas indisponíveis agora', detail: 'Você ainda pode encontrar parceiros aqui.', status: 'warn' })
    }

    // 3. Enquadramento final e varredura do ponteiro apontando para a cidade.
    // Margens do enquadramento final: barra da marca em cima, barra da cidade embaixo.
    const narrow = map.getContainer().clientWidth < 768
    const h = map.getContainer().clientHeight
    const framing = narrow
      ? { top: Math.min(84, h * 0.21), bottom: Math.min(242, h * 0.48), left: 24, right: 24 }
      : { top: Math.min(100, h * 0.24), bottom: Math.min(150, h * 0.32), left: 72, right: 72 }
    const target = targetFor(map, outline, framing)
    if (!target) {
      setNoWebGL(true)
      return
    }
    run.current.target = target
    setCityOutline(outline)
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
      await flyToTarget(map, target, { duration: narrow ? 1050 : flightDuration(map.getZoom(), target.zoom) })
    }
    if (!alive()) return
    if (run.current.skip) map.jumpTo({ center: target.center, zoom: target.zoom, padding: { left: 0, right: 0, top: 0, bottom: 0 } })

    // 5. A câmera pousa e revela o contorno.
    const reveal = revealOutline(map, reduced || run.current.skip ? 0 : narrow ? 380 : 900)
    run.current.sweepDone = reveal.finish
    await reveal.done
    run.current.sweepDone = () => {}
    if (!alive()) return
    setPhase('city')
    registerVisit()
    if (opts.quiet) {
      useLocal.setState({ step: 'today' })
      setEntering(false)
    }
  }
  const onReady = (map: MlMap) => {
    mapRef.current = map
    addOutlineLayers(map)
    setMapReady(map)
    // Em visitas seguintes, abra Hoje assim que o mapa ficar pronto.
    if (entering) void explore(undefined, { quiet: true })
  }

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
    map.once('moveend', () => requestAnimationFrame(() => window.dispatchEvent(new Event('radar:refit'))))
    if (reduced) map.jumpTo({ center: GLOBE_CENTER, zoom: 2.4, padding })
    else map.flyTo({ center: GLOBE_CENTER, zoom: 2.4, padding, duration: w < 768 ? 750 : 1400, essential: true })
  }

  const logout = useContext(AccountContext)
  useEffect(() => {
    const current = useAuth.getState().session?.user.id
    const activeRun = run.current
    return () => {
      activeRun.id++
      if (current !== useAuth.getState().session?.user.id) {
        useLocal.getState().reset()
        useRadar.getState().resetDemo()
      }
    }
  }, [])

  if (FORCE_LIST || noWebGL) {
    return (
      <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
        <ListFallback scenario={scenario} initial={city} reason={noWebGL ? 'webgl' : 'escolha'} />
      </MotionConfig>
    )
  }

  const busy = phase === 'sweep' || phase === 'flying'
  return (
    // Com movimento reduzido, as animações de interface deixam de deslocar elementos (só esmaecem).
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
    <div className={`app grain phase-${phase}${fading ? ' is-fading' : ''}`}>

      <header className="topbar">
        <Brand />
        {baseDown && (
          <p className="basemap-down" role="status">
            <span>Mapa indisponível</span> <a href="?modo=lista">Ver em lista</a>
          </p>
        )}
        {phase === 'globe' && !entering && <button type="button" className="btn-ghost account-exit" onClick={logout} aria-label="Sair da conta">Sair</button>}
        {!reduced && phase === 'globe' && !entering && (
          <button type="button" className="globe-pause" aria-pressed={spinPaused} onClick={() => setSpinPaused((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d={spinPaused ? 'M4 2 14 8 4 14Z' : 'M3 2h3v12H3zM10 2h3v12h-3z'} />
            </svg>
            <span className="sr-only">{spinPaused ? 'Girar o globo' : 'Pausar o globo'}</span>
          </button>
        )}
      </header>
      {entering && <p className="returning" role="status">Abrindo seu radar…</p>}

      <AnimatePresence>
        {phase === 'globe' && !entering && (
          <motion.section
            className="opening"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24, transition: { duration: 0.25 } }}
            transition={{ duration: reduced ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* A marca já está no topo: aqui vai um fato concreto sobre o que o radar lê. */}
            <p className="opening__eyebrow">
              {scenario.products.length} produtos Velmora · buscas reais do Google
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
              <button className="btn-gold" type="submit" disabled={!city || !mapReady}>
                {city && !mapReady ? 'Preparando o mapa…' : 'Explorar minha cidade'}
              </button>
              {steps.some((s) => s.status === 'warn') && (
                <p className="opening__warning" role="alert">Não foi possível abrir o mapa. <a href="?modo=lista">Continuar em lista</a></p>
              )}
            </form>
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

      {phase === 'city' && city && cityOutline && mapReady && (
        <Suspense fallback={<p className="returning" role="status">Abrindo sua cidade…</p>}>
          <LocalView
            map={mapReady}
            scenario={view}
            city={city}
            cityOutline={cityOutline}
            reduced={reduced}
            onBackToGlobe={backToGlobe}
            onReset={logout}
          />
        </Suspense>
      )}

      {/* O mapa vem por último na ordem de foco: pergunta, busca e painéis primeiro. */}
      <div className="stage">
        {phase === 'globe' || phase === 'sweep' ? <GlobeHalo frame={frame} /> : null}
        <Suspense fallback={null}>
          <GlobeMap
            leftInset={LEFT_INSET}
            spinning={phase === 'globe' && !spinPaused}
            onReady={onReady}
            onFrame={setFrame}
            onWebGLMissing={() => setNoWebGL(true)}
            onBaseMapDown={() => setBaseDown(true)}
          />
        </Suspense>
        {phase === 'globe' || phase === 'sweep' ? <GlobeShade frame={frame} /> : null}
        {phase === 'globe' && !entering && <Orbit frame={frame} />}
        {sweepAt && frame && <Sweep frame={frame} target={sweepAt} onDone={finishSweep} />}
      </div>
    </div>
    </MotionConfig>
  )
}
