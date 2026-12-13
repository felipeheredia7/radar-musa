import type { IncomingMessage, ServerResponse } from 'node:http'
import { createGoogleAds } from '../../server/googleAds.js'
import { handleStatus } from '../../server/http.js'

// Função da Vercel. As credenciais vêm das variáveis de ambiente do projeto; o cache fica em /tmp (some entre execuções).
const ads = createGoogleAds(process.env, '/tmp/radar-buscas')

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return handleStatus(ads, req, res)
}
