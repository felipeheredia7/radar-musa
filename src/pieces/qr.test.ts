import { describe, expect, it } from 'vitest'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { msaScenario } from '../data/scenarios'
import { buildCampaign, offerUrl } from '../engine/campaign'

// O QR da peça de balcão usa a mesma matriz (QRCode.create) com 4 módulos de margem, escuro sobre claro.
function decode(text: string): string | null {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const quiet = 4
  const cell = 6
  const size = (n + quiet * 2) * cell
  const px = new Uint8ClampedArray(size * size * 4).fill(255)
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (!qr.modules.get(r, c)) continue
      for (let y = 0; y < cell; y++)
        for (let x = 0; x < cell; x++) {
          const i = (((r + quiet) * cell + y) * size + (c + quiet) * cell + x) * 4
          px[i] = px[i + 1] = px[i + 2] = 8
        }
    }
  return jsQR(px, size, size)?.data ?? null
}

describe('QR de balcão · critério 6 da seção 11', () => {
  const aurora = msaScenario.scene!.businesses.find((b) => b.id === 'DEMO-A')!
  const bs = msaScenario.products.find((p) => p.id === 'VEL-BS-DGI')!
  const c = buildCampaign({ accountId: 'demo-camila', partner: aurora, product: bs, saleMode: 'estoque', refOverride: 'AU7K', now: '2026-12-10T10:00:00-03:00' })

  it('decodifica para a URL da campanha certa, no canal balcão', () => {
    const url = offerUrl('http://localhost:5173', c.tokens.balcao)
    expect(decode(url)).toBe(url)
    expect(url.endsWith(`/p/${c.tokens.balcao}`)).toBe(true)
    expect(c.tokens.balcao).not.toBe(c.tokens.status)
  })

  it('funciona com a URL pública configurável (VITE_DEMO_BASE_URL)', () => {
    const url = offerUrl('https://radar.exemplo.com.br/', c.tokens.balcao)
    expect(decode(url)).toBe(`https://radar.exemplo.com.br/p/${c.tokens.balcao}`)
  })
})
