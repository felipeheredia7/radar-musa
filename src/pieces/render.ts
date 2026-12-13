import { createElement } from 'react'
// react-dom/server e qrcode só carregam quando uma peça é gerada (ficam fora do carregamento inicial).
import { ProductArt } from '../components/ProductArt'
import type { Product } from '../data/scenarios/types'
import { color } from '../theme/tokens'

// Peças para compartilhar (seção 3), desenhadas em canvas para sair igual em toda exportação.

export const STORY = { w: 1080, h: 1920, safeTop: 250, safeBottom: 1630 } as const
export const COUNTER = { w: 1080, h: 1350 } as const

const DISPLAY = '"Archivo Variable", Archivo, system-ui, sans-serif'
const UI = '"Manrope Variable", Manrope, system-ui, sans-serif'

export async function ensureFonts() {
  await Promise.all([
    document.fonts.load(`800 96px ${DISPLAY}`),
    document.fonts.load(`700 40px ${UI}`),
    document.fonts.load(`500 40px ${UI}`),
  ])
}

/** Foto oficial do catálogo quando existir; senão, a ilustração de demonstração. */
async function productVisual(product: Product, size: number): Promise<{ img: HTMLImageElement; photo: boolean }> {
  if (product.image) {
    try {
      const img = new Image()
      img.src = `${import.meta.env.BASE_URL}${product.image}`
      await img.decode()
      return { img, photo: true }
    } catch {
      // cai para a ilustração
    }
  }
  return { img: await productImage(product.illustration, size), photo: false }
}

async function productImage(kind: Product['illustration'], size: number): Promise<HTMLImageElement> {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const svg = renderToStaticMarkup(createElement(ProductArt, { kind, size }))
  const withNs = svg.includes('xmlns') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`
  await img.decode()
  return img
}

function metal(ctx: CanvasRenderingContext2D, x0: number, x1: number) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0)
  g.addColorStop(0, '#9c7430')
  g.addColorStop(0.3, color.gold)
  g.addColorStop(0.5, color.champagne)
  g.addColorStop(0.7, color.gold)
  g.addColorStop(1, '#9c7430')
  return g
}

/** Quebra o texto em linhas que cabem na largura. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur)
      cur = w
    } else cur = t
  }
  if (cur) lines.push(cur)
  return lines
}

/** Ajusta o corpo da fonte para o texto caber numa linha. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, maxW: number) {
  let px = start
  ctx.font = font(px)
  while (ctx.measureText(text).width > maxW && px > 24) {
    px -= 2
    ctx.font = font(px)
  }
  return px
}

function demoTag(ctx: CanvasRenderingContext2D, cx: number, y: number, dark = true) {
  // As peças (Story, balcão, semana) não mostram buscas: o selo é sempre o da demonstração.
  const text = 'Demonstração · dados fictícios'
  ctx.font = `700 30px ${UI}`
  const w = ctx.measureText(text).width + 64
  ctx.fillStyle = dark ? 'rgba(8,7,7,0.72)' : 'rgba(118,22,41,0.1)'
  ctx.strokeStyle = dark ? 'rgba(229,182,88,0.5)' : 'rgba(118,22,41,0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, y - 28, w, 56, 28)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = dark ? color.champagne : color.wine
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, y + 1)
}

export interface StoryInput {
  partnerName: string
  product: Product
  line: string
  availability: string
  sellerName: string
  /** Antes do aceite registrado, a prévia traz a marca "Proposta" (seção 5). */
  proposal: boolean
}

/** Story do parceiro, 1080 × 1920. Conteúdo útil entre 250 e 1.630 px de altura. */
export async function renderStory(input: StoryInput): Promise<HTMLCanvasElement> {
  await ensureFonts()
  const { w, h, safeTop } = STORY
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  // Fundo ameixa com luz quente lateral e degradê vinho embaixo.
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#1c0f12')
  bg.addColorStop(0.55, color.plum)
  bg.addColorStop(1, '#4a1220')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  const glow = ctx.createRadialGradient(w * 0.5, 860, 40, w * 0.5, 860, 560)
  glow.addColorStop(0, 'rgba(229,182,88,0.38)')
  glow.addColorStop(1, 'rgba(229,182,88,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)

  // Arco fino dourado, eco do globo.
  ctx.strokeStyle = metal(ctx, 0, w)
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.ellipse(w / 2, 900, 470, 120, -0.18, Math.PI * 0.05, Math.PI * 1.05)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Nome aprovado do parceiro.
  ctx.fillStyle = color.gold
  ctx.font = `700 34px ${UI}`
  ctx.letterSpacing = '8px'
  ctx.fillText('INDICAÇÃO DE', w / 2, safeTop + 140)
  ctx.letterSpacing = '0px'
  fit(ctx, input.partnerName, (px) => `800 ${px}px ${DISPLAY}`, 104, w - 160)
  ctx.fillStyle = color.ivory
  ctx.fillText(input.partnerName, w / 2, safeTop + 240)

  // Embalagem sobre base de ouro escovado.
  const { img, photo } = await productVisual(input.product, 520)
  if (photo) {
    // Foto recortada sobre base de ouro escovado, contida numa caixa de 600 × 600.
    const box = 600
    const k = Math.min(box / img.naturalWidth, box / img.naturalHeight)
    const dw = img.naturalWidth * k
    const dh = img.naturalHeight * k
    const base = ctx.createRadialGradient(w / 2, 1160, 10, w / 2, 1160, 300)
    base.addColorStop(0, 'rgba(229,182,88,0.55)')
    base.addColorStop(1, 'rgba(229,182,88,0)')
    ctx.fillStyle = base
    ctx.beginPath()
    ctx.ellipse(w / 2, 1160, 300, 46, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.drawImage(img, w / 2 - dw / 2, 1150 - dh, dw, dh)
  } else {
    const ih = (520 * 96) / 80
    ctx.drawImage(img, w / 2 - 260, 560, 520, ih)
  }

  // Produto e frase de oferta.
  fit(ctx, input.product.shortName, (px) => `800 ${px}px ${DISPLAY}`, 112, w - 140)
  ctx.fillStyle = metal(ctx, 120, w - 120)
  ctx.fillText(input.product.shortName, w / 2, 1290)
  ctx.font = `500 42px ${UI}`
  ctx.fillStyle = 'rgba(255,247,238,0.86)'
  wrap(ctx, input.line, w - 220).forEach((l, i) => ctx.fillText(l, w / 2, 1364 + i * 54))

  ctx.font = `700 34px ${UI}`
  ctx.fillStyle = color.champagne
  ctx.fillText(input.availability, w / 2, 1486)

  // Espaço livre para o adesivo de link do Instagram (1.510–1.580 px).
  ctx.font = `500 28px ${UI}`
  ctx.fillStyle = 'rgba(255,247,238,0.6)'
  ctx.fillText(`Atendimento: ${input.sellerName}`, w / 2, 1612)

  // Identificação da demo dentro da área útil, acima do nome do parceiro.
  demoTag(ctx, w / 2, safeTop + 50)

  if (input.proposal) {
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-0.42)
    ctx.font = `800 200px ${DISPLAY}`
    ctx.fillStyle = 'rgba(255,229,174,0.13)'
    ctx.strokeStyle = 'rgba(255,229,174,0.35)'
    ctx.lineWidth = 3
    ctx.fillText('PROPOSTA', 0, 60)
    ctx.strokeText('PROPOSTA', 0, 60)
    ctx.restore()
  }
  return c
}

export interface CounterInput {
  partnerName: string
  productName: string
  url: string
  shortUrl: string
  ref: string
}

/** Peça de balcão: QR escuro em fundo claro, margem livre de 4 módulos, URL curta legível. */
export async function renderCounter(input: CounterInput): Promise<HTMLCanvasElement> {
  await ensureFonts()
  const { w, h } = COUNTER
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color.ivory
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = color.wine
  ctx.fillRect(0, 0, w, 16)

  ctx.textAlign = 'center'
  ctx.fillStyle = color.wine
  ctx.font = `700 32px ${UI}`
  ctx.letterSpacing = '6px'
  ctx.fillText('APONTE A CÂMERA', w / 2, 120)
  ctx.letterSpacing = '0px'
  fit(ctx, input.productName, (px) => `800 ${px}px ${DISPLAY}`, 84, w - 160)
  ctx.fillStyle = color.obsidian
  ctx.fillText(input.productName, w / 2, 210)
  ctx.font = `500 36px ${UI}`
  ctx.fillStyle = 'rgba(8,7,7,0.7)'
  ctx.fillText(`Indicação de ${input.partnerName}`, w / 2, 268)

  // QR com margem livre de 4 módulos, escuro sobre claro.
  const { default: QRCode } = await import('qrcode')
  const qr = QRCode.create(input.url, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const quiet = 4
  const box = 640
  const cell = Math.floor(box / (n + quiet * 2))
  const size = cell * (n + quiet * 2)
  const x0 = (w - size) / 2
  const y0 = 320
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(x0, y0, size, size)
  ctx.fillStyle = color.obsidian
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (qr.modules.get(r, col)) ctx.fillRect(x0 + (col + quiet) * cell, y0 + (r + quiet) * cell, cell, cell)
    }
  }

  ctx.font = `700 40px ${UI}`
  ctx.fillStyle = color.obsidian
  fit(ctx, input.shortUrl, (px) => `700 ${px}px ${UI}`, 40, w - 140)
  ctx.fillText(input.shortUrl, w / 2, y0 + size + 72)
  ctx.font = `500 30px ${UI}`
  ctx.fillStyle = 'rgba(8,7,7,0.65)'
  ctx.fillText(`Ref. ${input.ref} · atendimento pelo WhatsApp`, w / 2, y0 + size + 120)

  demoTag(ctx, w / 2, h - 70, false)
  return c
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = filename
  a.click()
}

export interface WeeklyInput {
  cityName: string
  uf: string
  center: [number, number] // lng, lat da cidade
  outline: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } | null
  productName: string | null
  /** Dado comercial da própria aluna, autorizado para publicação. */
  activePartnerships: number
  sellerName: string
}

/**
 * Meu radar da semana (seção 3): Story 1080 × 1920 com o recorte do globo em ouro.
 * Nunca leva áreas de clientes, telefones, coordenadas, nomes de parceiros ou volumes de fornecedor.
 * Ilustração cartográfica própria: graticulado ortográfico + contorno oficial do IBGE.
 */
export async function renderWeekly(input: WeeklyInput): Promise<HTMLCanvasElement> {
  await ensureFonts()
  const { w, h, safeTop } = STORY
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, color.obsidian)
  bg.addColorStop(0.6, '#1a0d10')
  bg.addColorStop(1, color.plum)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.textAlign = 'center'
  ctx.fillStyle = color.gold
  ctx.font = `700 34px ${UI}`
  ctx.letterSpacing = '8px'
  ctx.fillText('MEU RADAR DA SEMANA', w / 2, safeTop + 40)
  ctx.letterSpacing = '0px'

  // Globo ortográfico centrado na cidade, levemente inclinado para o norte.
  const R = 330
  const cx = w / 2
  const cy = 720
  const rad = Math.PI / 180
  const lam0 = input.center[0] * rad
  const phi0 = (input.center[1] + 14) * rad
  const project = (lng: number, lat: number): [number, number] | null => {
    const l = lng * rad
    const p = lat * rad
    const cosc = Math.sin(phi0) * Math.sin(p) + Math.cos(phi0) * Math.cos(p) * Math.cos(l - lam0)
    if (cosc < 0) return null
    return [cx + R * Math.cos(p) * Math.sin(l - lam0), cy - R * (Math.cos(phi0) * Math.sin(p) - Math.sin(phi0) * Math.cos(p) * Math.cos(l - lam0))]
  }

  const halo = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.35)
  halo.addColorStop(0, 'rgba(229,182,88,0.28)')
  halo.addColorStop(1, 'rgba(229,182,88,0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, cy - R * 1.4, w, R * 2.8)
  const sphere = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R)
  sphere.addColorStop(0, '#3a1c22')
  sphere.addColorStop(1, '#0d0808')
  ctx.fillStyle = sphere
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.fill()

  const line = (pts: [number, number][]) => {
    let pen = false
    ctx.beginPath()
    for (const [lng, lat] of pts) {
      const q = project(lng, lat)
      if (!q) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(q[0], q[1])
      else ctx.moveTo(q[0], q[1])
      pen = true
    }
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(229,182,88,0.32)'
  ctx.lineWidth = 1.5
  for (let lng = -180; lng < 180; lng += 15) line(Array.from({ length: 73 }, (_, i) => [lng, -90 + i * 2.5] as [number, number]))
  for (let lat = -75; lat <= 75; lat += 15) line(Array.from({ length: 145 }, (_, i) => [-180 + i * 2.5, lat] as [number, number]))
  ctx.strokeStyle = metal(ctx, cx - R, cx + R)
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.stroke()

  // Ponto da cidade com dois anéis (sem pulso contínuo: é uma imagem).
  const pin = project(input.center[0], input.center[1])
  if (pin) {
    for (const [r, a] of [
      [54, 0.25],
      [30, 0.5],
    ] as const) {
      ctx.strokeStyle = `rgba(255,229,174,${a})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(pin[0], pin[1], r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = color.champagne
    ctx.beginPath()
    ctx.arc(pin[0], pin[1], 10, 0, Math.PI * 2)
    ctx.fill()
  }

  // Recorte: contorno oficial da cidade numa lente dourada.
  const lens = { x: cx + 250, y: cy + 250, r: 150 }
  if (input.outline) {
    if (pin) {
      ctx.strokeStyle = 'rgba(229,182,88,0.6)'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 8])
      ctx.beginPath()
      ctx.moveTo(pin[0], pin[1])
      ctx.lineTo(lens.x - lens.r * 0.7, lens.y - lens.r * 0.7)
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.fillStyle = 'rgba(8,7,7,0.92)'
    ctx.beginPath()
    ctx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = metal(ctx, lens.x - lens.r, lens.x + lens.r)
    ctx.lineWidth = 4
    ctx.stroke()
    const polys = (input.outline.type === 'Polygon' ? [input.outline.coordinates] : input.outline.coordinates) as number[][][][]
    const all = polys.flat(2)
    const xs = all.map((q) => q[0])
    const ys = all.map((q) => q[1])
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const k = Math.cos(((minY + maxY) / 2) * rad)
    const s = (lens.r * 1.35) / Math.max((maxX - minX) * k, maxY - minY)
    const ox = lens.x - (((minX + maxX) / 2) * k * s)
    const oy = lens.y + ((minY + maxY) / 2) * s
    ctx.save()
    ctx.beginPath()
    ctx.arc(lens.x, lens.y, lens.r - 4, 0, Math.PI * 2)
    ctx.clip()
    ctx.beginPath()
    for (const poly of polys)
      for (const ring of poly)
        ring.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * k * s, oy - y * s) : ctx.moveTo(ox + x * k * s, oy - y * s)))
    ctx.fillStyle = 'rgba(118,22,41,0.55)'
    ctx.fill('evenodd')
    ctx.strokeStyle = color.champagne
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.restore()
  }

  // Texto: cidade, produto e um dado comercial da própria aluna.
  fit(ctx, input.cityName, (px) => `800 ${px}px ${DISPLAY}`, 120, w - 160)
  ctx.fillStyle = metal(ctx, 120, w - 120)
  ctx.fillText(input.cityName, w / 2, 1240)
  ctx.font = `500 40px ${UI}`
  ctx.fillStyle = 'rgba(255,247,238,0.75)'
  ctx.fillText(input.uf, w / 2, 1300)

  if (input.productName) {
    ctx.font = `500 38px ${UI}`
    ctx.fillStyle = 'rgba(255,247,238,0.85)'
    ctx.fillText(`Testando ${input.productName}`, w / 2, 1390)
  }
  const n = input.activePartnerships
  ctx.font = `800 76px ${DISPLAY}`
  ctx.fillStyle = color.ivory
  ctx.fillText(n > 0 ? `${n} ${n === 1 ? 'parceria ativa' : 'parcerias ativas'}` : 'Primeira semana no radar', w / 2, 1500)

  ctx.font = `500 30px ${UI}`
  ctx.fillStyle = 'rgba(255,247,238,0.6)'
  ctx.fillText(`${input.sellerName} · Radar Musa · MSA`, w / 2, 1590)
  demoTag(ctx, w / 2, safeTop + 120)
  return c
}
