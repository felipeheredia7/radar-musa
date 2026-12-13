import { AnimatePresence, motion } from 'motion/react'
import type { StepLog } from '../state/store'

/**
 * Etapas de processamento. Só aparecem as que de fato rodaram (seção 3),
 * cada uma com a fonte e, quando houver, a data da última atualização do cache.
 */
export function ProcessSteps({ steps }: { steps: StepLog[] }) {
  return (
    <ol className="steps" aria-live="polite" aria-label="Etapas da análise">
      <AnimatePresence initial={false}>
        {steps.map((s) => (
          <motion.li
            key={s.id}
            className={`steps__item is-${s.status}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="steps__icon" aria-hidden="true">
              {s.status === 'done' ? <Check /> : s.status === 'warn' ? '!' : <span className="steps__spin" />}
            </span>
            <span className="steps__text">
              <span className="steps__label">{s.label}</span>
              {s.detail && <span className="steps__detail">{s.detail}</span>}
            </span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  )
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12">
      <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
