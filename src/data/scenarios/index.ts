import { msaScenario } from './msa'
import { v1Scenario } from './v1'
import type { Scenario, ScenarioId } from './types'

export const scenarios: Record<ScenarioId, Scenario> = { msa: msaScenario, v1: v1Scenario }
export const DEFAULT_SCENARIO: ScenarioId = 'msa'

export { msaScenario, v1Scenario }
export type { Scenario, ScenarioId }
