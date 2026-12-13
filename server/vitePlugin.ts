import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { loadEnv, type Plugin } from 'vite'
import { createGoogleAds } from './googleAds.ts'
import { handleBuscas, handleStatus } from './http.ts'

// Rotas locais do Radar Musa no próprio servidor do Vite (dev e preview):
//   GET  /api/buscas/status  → se as credenciais estão no .env (sem revelar valores)
//   POST /api/buscas         → volumes do Google Ads para uma cidade e uma lista de produtos

export function radarApi(): Plugin {
  let ads: ReturnType<typeof createGoogleAds>
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url?.split('?')[0]
    if (url === '/api/buscas/status') return handleStatus(ads, req, res)
    if (url === '/api/buscas') return handleBuscas(ads, req, res)
    next()
  }
  return {
    name: 'radar-api',
    configResolved(config) {
      const env = loadEnv(config.mode, config.root, 'GOOGLE_ADS_')
      ads = createGoogleAds(env, join(config.root, '.cache', 'buscas'))
    },
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
