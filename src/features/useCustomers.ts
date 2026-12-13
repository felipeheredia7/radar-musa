import { useMemo } from 'react'
import type { Scenario } from '../data/scenarios'
import { DEMO_TODAY } from '../data/scenarios/history'
import type { OperationEvent } from '../engine/events'
import { completeDaysWindow } from '../engine/dates'
import { addEvents, customerAreas, emptyLog, UNKNOWN_REGION } from '../engine/events'
import { suppressCells } from '../engine/suppression'
import { useOps } from '../state/ops'

/**
 * Camada "Minhas clientes" da conta: eventos registrados pela própria revendedora,
 * em dias completos, já com a proteção de poucos dados. Mapa e lista usam o mesmo cálculo.
 */
export function useCustomers(_scenario: Scenario, _cityCode: string, days: 30 | 90) {
  const opsEvents = useOps((s) => s.events)
  const accountId = useOps((s) => s.accountId)
  const window = useMemo(() => completeDaysWindow(DEMO_TODAY, days), [days])
  // Sem histórico importado: só o que a revendedora registra no app.
  const history = useMemo<OperationEvent[]>(() => [], [])
  const raw = useMemo(
    () => customerAreas(addEvents(emptyLog(), [...history, ...opsEvents]), { accountId, window }),
    [history, opsEvents, accountId, window],
  )
  const cells = useMemo(() => suppressCells(raw.filter((c) => c.district !== UNKNOWN_REGION)), [raw])
  const unknownRegion = raw.filter((c) => c.district === UNKNOWN_REGION).reduce((a, c) => a + c.interested, 0)
  const historyFrom = history.reduce((m, e) => (e.at.slice(0, 10) < m ? e.at.slice(0, 10) : m), '9999')
  const districts = useMemo(() => {
    const total = new Map<string, number>()
    for (const c of cells) if (c.buyers != null || c.interested != null) total.set(c.district, (total.get(c.district) ?? 0) + (c.buyers ?? 0))
    return [...total.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d]) => d)
  }, [cells])
  return { window, history, cells, unknownRegion, historyFrom, districts }
}
