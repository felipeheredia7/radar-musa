import type { IncomingMessage, ServerResponse } from 'node:http'
import { checkAccess, type AuthEnv } from './auth.js'
import { AdsError, type CityQuery, type ProductQuery, type createGoogleAds } from './googleAds.js'

// Rotas do Radar Musa, comuns ao servidor do Vite (dev e preview) e às funções da Vercel:
//   GET  /api/buscas/status  → se as credenciais estão configuradas (sem revelar valores)
//   POST /api/buscas         → volumes do Google Ads para uma cidade e uma lista de produtos

type Ads = ReturnType<typeof createGoogleAds>

export function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > 64_000) reject(new AdsError('Pedido grande demais', 413))
      else chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

export function parse(raw: string): { city: CityQuery; products: ProductQuery[]; refresh: boolean } {
  const j = JSON.parse(raw) as { city?: Partial<CityQuery>; products?: Partial<ProductQuery>[]; refresh?: boolean }
  const city = j.city
  if (!city || !/^\d{7}$/.test(String(city.code)) || !city.name || !/^[A-Z]{2}$/.test(String(city.uf))) throw new AdsError('Cidade inválida', 400)
  const products = (j.products ?? []).slice(0, 40).map((p) => ({
    id: String(p.id ?? '').slice(0, 40),
    keywords: (Array.isArray(p.keywords) ? p.keywords : []).slice(0, 10).map((k) => String(k).slice(0, 80)),
  }))
  if (!products.length || products.some((p) => !p.id || !p.keywords.length)) throw new AdsError('Produtos sem termos de busca', 400)
  return { city: { code: String(city.code), name: String(city.name), uf: String(city.uf) }, products, refresh: !!j.refresh }
}

function deny(res: ServerResponse, status: 401 | 503) {
  send(res, status, { error: status === 401 ? 'Entre na sua conta para continuar.' : 'Acesso indisponível no momento.' })
}

export async function handleStatus(ads: Ads, req: IncomingMessage, res: ServerResponse, env: AuthEnv = process.env) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' })
  const status = await checkAccess(req.headers.authorization, env)
  if (status !== 200) return deny(res, status)
  send(res, 200, { configured: ads.configured, missing: ads.missing })
}

export async function handleBuscas(ads: Ads, req: IncomingMessage, res: ServerResponse, env: AuthEnv = process.env) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' })
  const access = await checkAccess(req.headers.authorization, env)
  if (access !== 200) return deny(res, access)
  try {
    const { city, products, refresh } = parse(await readBody(req))
    send(res, 200, await ads.volumes(city, products, { refresh }))
  } catch (e) {
    const status = e instanceof AdsError ? e.status : 500
    send(res, status, { error: e instanceof Error ? e.message : 'Falha ao consultar o Google Ads' })
  }
}
