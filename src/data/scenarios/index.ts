import { msaScenario } from './msa'
import { appScenario } from './app'
import { v1Scenario } from './v1'
import type { Scenario, ScenarioId } from './types'

export const scenarios: Record<ScenarioId, Scenario> = { msa: msaScenario, v1: v1Scenario }
export const DEFAULT_SCENARIO: ScenarioId = 'msa'

// msa e v1 são cenários fictícios, usados só pelos testes. O app usa appScenario.
export { appScenario, msaScenario, v1Scenario }
export type { Scenario, ScenarioId }
