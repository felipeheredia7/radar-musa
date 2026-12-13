import { describe, expect, it } from 'vitest'
import { msaScenario } from '../data/scenarios'
import { rankCandidates, releaseReservation, reservedByOthers, tryReserve } from './partners'

const BS = msaScenario.products.find((p) => p.id === 'VEL-BS-DGI')!
const scene = msaScenario.scene!.businesses
const t0 = new Date('2026-12-10T10:00:00-03:00')

describe('Reserva de contato · seção 5 e critério 8 da seção 11', () => {
  it('duas alunas disputando o mesmo parceiro: só a primeira reserva', () => {
    const a = tryReserve([], 'DEMO-A', 'camila', t0)
    expect(a.ok).toBe(true)
    const b = tryReserve(a.ok ? a.reservations : [], 'DEMO-A', 'bruna', t0)
    expect(b).toEqual({ ok: false, reason: 'reservado_por_outra' })
  })

  it('a outra aluna vê só a indisponibilidade; o local some das sugestões dela', () => {
    const r = tryReserve([], 'DEMO-A', 'camila', t0)
    const list = r.ok ? r.reservations : []
    const others = reservedByOthers(list, 'bruna', t0)
    expect(rankCandidates(BS, scene, { reservedByOthers: others }).map((c) => c.business.id)).not.toContain('DEMO-A')
    expect(reservedByOthers(list, 'camila', t0).size).toBe(0)
  })

  it('expira em 24 h e pode ser liberada antes pela dona', () => {
    const r = tryReserve([], 'DEMO-A', 'camila', t0)
    const list = r.ok ? r.reservations : []
    const later = new Date(t0.getTime() + 24 * 3600_000 + 1)
    expect(tryReserve(list, 'DEMO-A', 'bruna', later).ok).toBe(true)
    expect(releaseReservation(list, 'DEMO-A', 'bruna')).toHaveLength(1) // só a dona libera
    expect(tryReserve(releaseReservation(list, 'DEMO-A', 'camila'), 'DEMO-A', 'bruna', t0).ok).toBe(true)
  })
})
