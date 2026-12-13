import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Volumes de busca reais pelo Google Ads (Keyword Planner), só no servidor (seções 6 e 8).
// As credenciais vêm do .env e nunca chegam ao navegador. Sem developer token: o acesso da
// API v26 é pelo nível do projeto no Google Cloud.

const API = 'https://googleads.googleapis.com/v26'
const LANG_PT = 'languageConstants/1014'
// Dados mensais: 30 dias de cache. Para a gravação, os números ficam estáveis entre tomadas.
const TTL_MS = 30 * 24 * 3600_000

export interface AdsEnv {
  GOOGLE_ADS_CLIENT_ID?: string
  GOOGLE_ADS_CLIENT_SECRET?: string
  GOOGLE_ADS_REFRESH_TOKEN?: string
  GOOGLE_ADS_LOGIN_CUSTOMER_ID?: string
  GOOGLE_ADS_CUSTOMER_ID?: string
}

export interface CityQuery {
  code: string // IBGE
  name: string
  uf: string
}

export interface ProductQuery {
  id: string
  keywords: string[]
}

export interface ProductVolume {
  productId: string
  /** Média dos 12 meses; null quando o Google não tem leitura para nenhum termo. */
  average: number | null
  series: (number | null)[] // alinhada com `months`
  /** Termos efetivamente contados (variantes próximas viram um termo só). */
  terms: { text: string; average: number | null }[]
}

export interface CityVolumes {
  source: 'Google Ads · Keyword Planner'
  fetchedAt: string
  geo: { resourceName: string; canonicalName: string }
  months: string[] // AAAA-MM, do mais antigo ao mais recente
  products: ProductVolume[]
  /** true quando a API falhou e o resultado veio do cache antigo. */
  stale?: boolean
}

const UF_NAME: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapa', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceara', DF: 'Federal District',
  ES: 'Espirito Santo', GO: 'Goias', MA: 'Maranhao', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Para', PB: 'Paraiba', PR: 'Parana', PE: 'Pernambuco', PI: 'Piaui', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondonia', RR: 'Roraima', SC: 'Santa Catarina',
  SP: 'Sao Paulo', SE: 'Sergipe', TO: 'Tocantins',
}
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export class AdsError extends Error {
  status: number
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}

export function createGoogleAds(env: AdsEnv, cacheDir: string) {
  const missing = (['GOOGLE_ADS_CLIENT_ID', 'GOOGLE_ADS_CLIENT_SECRET', 'GOOGLE_ADS_REFRESH_TOKEN', 'GOOGLE_ADS_CUSTOMER_ID'] as const).filter(
    (k) => !env[k],
  )
  let token: { value: string; until: number } | null = null

  async function accessToken(): Promise<string> {
    if (token && token.until > Date.now() + 60_000) return token.value
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GOOGLE_ADS_CLIENT_ID!,
        client_secret: env.GOOGLE_ADS_CLIENT_SECRET!,
        refresh_token: env.GOOGLE_ADS_REFRESH_TOKEN!,
        grant_type: 'refresh_token',
      }),
    })
    const j = (await r.json()) as { access_token?: string; expires_in?: number; error?: string }
    if (!r.ok || !j.access_token) throw new AdsError(`Autorização do Google recusada (${j.error ?? r.status})`, 401)
    token = { value: j.access_token, until: Date.now() + (j.expires_in ?? 3600) * 1000 }
    return token.value
  }

  async function call<T>(path: string, body: unknown): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' }
    if (env.GOOGLE_ADS_LOGIN_CUSTOMER_ID) headers['login-customer-id'] = env.GOOGLE_ADS_LOGIN_CUSTOMER_ID.replace(/-/g, '')
    const r = await fetch(`${API}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
    const j = await r.json()
    if (!r.ok) {
      const msg = (j as { error?: { message?: string } }).error?.message ?? `HTTP ${r.status}`
      throw new AdsError(`Google Ads: ${msg}`, r.status)
    }
    return j as T
  }

  /** Município do IBGE → alvo geográfico do Google (cidade no estado certo). */
  async function geoFor(city: CityQuery) {
    type S = { geoTargetConstantSuggestions?: { geoTargetConstant: { resourceName: string; canonicalName: string; targetType: string } }[] }
    const j = await call<S>('geoTargetConstants:suggest', { locale: 'pt', countryCode: 'BR', locationNames: { names: [city.name] } })
    const state = fold(UF_NAME[city.uf] ?? '')
    const list = (j.geoTargetConstantSuggestions ?? []).map((s) => s.geoTargetConstant)
    const hit =
      list.find((g) => g.targetType === 'City' && fold(g.canonicalName).startsWith(fold(city.name) + ',') && fold(g.canonicalName).includes(state)) ??
      list.find((g) => g.targetType === 'Municipality' && fold(g.canonicalName).includes(state) && fold(g.canonicalName).startsWith(fold(city.name)))
    if (!hit) throw new AdsError(`O Google Ads não tem ${city.name} (${city.uf}) como cidade segmentável`, 404)
    return { resourceName: hit.resourceName, canonicalName: hit.canonicalName }
  }

  async function fetchVolumes(city: CityQuery, products: ProductQuery[]): Promise<CityVolumes> {
    const geo = await geoFor(city)
    const keywords = [...new Set(products.flatMap((p) => p.keywords.map((k) => k.trim().toLowerCase())).filter(Boolean))]
    type R = {
      results?: {
        text: string
        closeVariants?: string[]
        keywordMetrics?: { avgMonthlySearches?: string; monthlySearchVolumes?: { year: string; month: string; monthlySearches?: string }[] }
      }[]
    }
    const j = await call<R>(`customers/${env.GOOGLE_ADS_CUSTOMER_ID!.replace(/-/g, '')}:generateKeywordHistoricalMetrics`, {
      keywords,
      geoTargetConstants: [geo.resourceName],
      language: LANG_PT,
      keywordPlanNetwork: 'GOOGLE_SEARCH',
    })

    // Variantes próximas voltam num único resultado: cada termo é contado uma vez.
    const byText = new Map<string, { average: number | null; months: Map<string, number> }>()
    const owner = new Map<string, string>() // termo pedido → resultado que o representa
    const allMonths = new Set<string>()
    for (const r of j.results ?? []) {
      const months = new Map<string, number>()
      for (const v of r.keywordMetrics?.monthlySearchVolumes ?? []) {
        const m = `${v.year}-${String(MONTHS.indexOf(v.month) + 1).padStart(2, '0')}`
        months.set(m, Number(v.monthlySearches ?? 0))
        allMonths.add(m)
      }
      const key = r.text.toLowerCase()
      byText.set(key, { average: r.keywordMetrics?.avgMonthlySearches != null ? Number(r.keywordMetrics.avgMonthlySearches) : null, months })
      owner.set(key, key)
      for (const v of r.closeVariants ?? []) owner.set(v.toLowerCase(), key)
    }
    const months = [...allMonths].sort().slice(-12)

    const out: ProductVolume[] = products.map((p) => {
      const keys = [...new Set(p.keywords.map((k) => owner.get(k.trim().toLowerCase())).filter((k): k is string => !!k))]
      const terms = keys.map((k) => ({ text: k, average: byText.get(k)!.average }))
      const withData = keys.filter((k) => byText.get(k)!.months.size > 0)
      const series = months.map((m) => (withData.length ? withData.reduce((a, k) => a + (byText.get(k)!.months.get(m) ?? 0), 0) : null))
      const known = series.filter((v): v is number => v != null)
      return {
        productId: p.id,
        average: known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null,
        series,
        terms,
      }
    })
    return { source: 'Google Ads · Keyword Planner', fetchedAt: new Date().toISOString(), geo, months, products: out }
  }

  const cacheFile = (city: CityQuery, products: ProductQuery[]) => {
    const h = createHash('sha1').update(JSON.stringify(products)).digest('hex').slice(0, 10)
    return join(cacheDir, `${city.code}-${h}.json`)
  }

  return {
    configured: missing.length === 0,
    missing,
    /** Cache primeiro (7 dias); se a API falhar, devolve o cache antigo marcado como `stale`. */
    async volumes(city: CityQuery, products: ProductQuery[], opts: { refresh?: boolean } = {}): Promise<CityVolumes> {
      const file = cacheFile(city, products)
      let cached: CityVolumes | null = null
      try {
        cached = JSON.parse(await readFile(file, 'utf8')) as CityVolumes
      } catch {
        cached = null
      }
      if (cached && !opts.refresh && Date.now() - Date.parse(cached.fetchedAt) < TTL_MS) return cached
      if (missing.length) {
        if (cached) return { ...cached, stale: true }
        throw new AdsError(`Credenciais do Google Ads ausentes no .env: ${missing.join(', ')}`, 503)
      }
      try {
        const fresh = await fetchVolumes(city, products)
        await mkdir(cacheDir, { recursive: true })
        await writeFile(file, JSON.stringify(fresh, null, 1))
        return fresh
      } catch (e) {
        if (cached) return { ...cached, stale: true }
        throw e
      }
    },
  }
}
