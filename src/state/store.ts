import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_SCENARIO, type ScenarioId } from '../data/scenarios'

// Estado global do Radar Musa. Só o que precisa sobreviver entre visitas vai para o localStorage.

export type Phase = 'globe' | 'sweep' | 'flying' | 'city'

export interface StepLog {
  id: string
  label: string
  detail?: string
  status: 'running' | 'done' | 'warn'
}

interface RadarState {
  scenarioId: ScenarioId
  cityCode: string | null
  visits: number
  phase: Phase
  steps: StepLog[]
  setScenario: (id: ScenarioId) => void
  setCity: (code: string | null) => void
  setPhase: (p: Phase) => void
  startSteps: () => void
  step: (s: StepLog) => void
  registerVisit: () => void
  resetDemo: () => void
}

export const useRadar = create<RadarState>()(
  persist(
    (set) => ({
      scenarioId: DEFAULT_SCENARIO,
      cityCode: null,
      visits: 0,
      phase: 'globe',
      steps: [],
      setScenario: (scenarioId) => set({ scenarioId }),
      setCity: (cityCode) => set({ cityCode }),
      setPhase: (phase) => set({ phase }),
      startSteps: () => set({ steps: [] }),
      step: (s) =>
        set((st) => {
          const i = st.steps.findIndex((x) => x.id === s.id)
          if (i < 0) return { steps: [...st.steps, s] }
          const steps = st.steps.slice()
          steps[i] = s
          return { steps }
        }),
      registerVisit: () => set((st) => ({ visits: st.visits + 1 })),
      resetDemo: () => set({ scenarioId: DEFAULT_SCENARIO, cityCode: null, visits: 0, phase: 'globe', steps: [] }),
    }),
    {
      name: 'radar-musa',
      // Versão 2: a cidade deixa de começar em Porto Alegre.
      version: 2,
      migrate: () => ({ cityCode: null, visits: 0 }) as unknown as RadarState,
      partialize: (s) => ({ scenarioId: s.scenarioId, cityCode: s.cityCode, visits: s.visits }),
    },
  ),
)
