// Importação do CSV normalizado de buscas (seção 8).
// Prévia com motivos de rejeição por linha e publicação atômica de uma versão.
// Unicidade por fonte, geografia, grupo canônico, mês e versão: importar duas vezes não duplica.

export const CSV_HEADER = [
  'ibge_code',
  'geo_id',
  'product_sku',
  'keyword',
  'canonical_group_id',
  'month',
  'searches',
  'status',
  'source',
  'is_demo',
] as const

export type CsvStatus = 'available' | 'unavailable' | 'partial'

export interface SearchRow {
  ibgeCode: string
  geoId: string
  productSku: string
  keyword: string
  canonicalGroupId: string
  month: string
  searches: number | null
  status: CsvStatus
  source: string
  isDemo: boolean
}

export interface Rejection {
  line: number // linha do arquivo, contando o cabeçalho como 1
  reasons: string[]
}

export interface ImportPreview {
  version: string
  rows: SearchRow[]
  rejected: Rejection[]
}

export interface StoredRow extends SearchRow {
  version: string // versão que publicou esta linha
}

export interface MetricStore {
  version: string | null
  rows: Map<string, StoredRow>
}

export const emptyStore = (): MetricStore => ({ version: null, rows: new Map() })

/** Chave natural da leitura. Uma versão nova substitui a leitura anterior da mesma chave. */
export const rowKey = (r: SearchRow) => [r.source, r.geoId, r.canonicalGroupId, r.month].join('|')

/** Divide uma linha CSV respeitando aspas. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

export function previewCsv(text: string, version: string): ImportPreview {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  const header = splitCsvLine(lines[0] ?? '')
  const rows: SearchRow[] = []
  const rejected: Rejection[] = []

  const missing = CSV_HEADER.filter((h) => !header.includes(h))
  if (missing.length) {
    return { version, rows, rejected: [{ line: 1, reasons: [`Colunas ausentes: ${missing.join(', ')}`] }] }
  }
  const col = (cells: string[], name: (typeof CSV_HEADER)[number]) => cells[header.indexOf(name)] ?? ''

  const seenInFile = new Map<string, number>()
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i]
    if (!raw.trim()) continue
    const cells = splitCsvLine(raw)
    const reasons: string[] = []

    const ibgeCode = col(cells, 'ibge_code')
    if (!/^\d{7}$/.test(ibgeCode)) reasons.push('Código IBGE precisa de 7 dígitos')
    const month = col(cells, 'month')
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) reasons.push('Mês fora do formato AAAA-MM')
    const status = col(cells, 'status') as CsvStatus
    if (!['available', 'unavailable', 'partial'].includes(status)) reasons.push('Status inválido')
    const rawSearches = col(cells, 'searches')
    let searches: number | null = null
    if (rawSearches !== '') {
      const n = Number(rawSearches)
      if (!Number.isInteger(n) || n < 0) reasons.push('Buscas precisam ser um inteiro ≥ 0')
      else searches = n
    }
    if (status === 'available' && searches == null) reasons.push('Linha disponível sem número de buscas')
    const isDemoRaw = col(cells, 'is_demo').toLowerCase()
    if (!['true', 'false'].includes(isDemoRaw)) reasons.push('is_demo deve ser true ou false')
    for (const f of ['geo_id', 'product_sku', 'canonical_group_id', 'source'] as const) {
      if (!col(cells, f)) reasons.push(`Campo ${f} vazio`)
    }

    const row: SearchRow = {
      ibgeCode,
      geoId: col(cells, 'geo_id'),
      productSku: col(cells, 'product_sku'),
      keyword: col(cells, 'keyword'),
      canonicalGroupId: col(cells, 'canonical_group_id'),
      month,
      searches: status === 'unavailable' ? null : searches,
      status,
      source: col(cells, 'source'),
      isDemo: isDemoRaw === 'true',
    }

    if (!reasons.length) {
      const k = rowKey(row)
      const prev = seenInFile.get(k)
      if (prev != null) reasons.push(`Repete a linha ${prev} (mesma fonte, geografia, grupo e mês)`)
      else seenInFile.set(k, i + 1)
    }

    if (reasons.length) rejected.push({ line: i + 1, reasons })
    else rows.push(row)
  }
  return { version, rows, rejected }
}

export type PublishResult = { ok: true; store: MetricStore } | { ok: false; store: MetricStore; error: string }

/**
 * Publica a prévia como uma versão nova, de forma atômica.
 * Se houver qualquer rejeição, nada muda e a versão válida anterior continua.
 * Republicar o mesmo arquivo substitui as mesmas chaves: os totais não dobram.
 */
export function publish(store: MetricStore, preview: ImportPreview): PublishResult {
  if (preview.rejected.length) {
    return { ok: false, store, error: `${preview.rejected.length} linha(s) rejeitada(s); versão anterior mantida` }
  }
  if (!preview.rows.length) return { ok: false, store, error: 'Arquivo sem linhas válidas' }
  const next = new Map(store.rows)
  for (const r of preview.rows) next.set(rowKey(r), { ...r, version: preview.version })
  return { ok: true, store: { version: preview.version, rows: next } }
}

/**
 * Buscas de um produto num mês: soma de grupos canônicos distintos.
 * Um grupo compartilhado entra uma vez. null se nenhum grupo tiver leitura.
 */
export function monthTotal(store: MetricStore, geoId: string, sku: string, month: string): number | null {
  const byGroup = new Map<string, number | null>()
  for (const r of store.rows.values()) {
    if (r.geoId !== geoId || r.productSku !== sku || r.month !== month) continue
    if (!byGroup.has(r.canonicalGroupId) || byGroup.get(r.canonicalGroupId) == null) byGroup.set(r.canonicalGroupId, r.searches)
  }
  const vals = [...byGroup.values()].filter((v): v is number => v != null)
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null
}
