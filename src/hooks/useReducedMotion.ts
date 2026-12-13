import { useSyncExternalStore } from 'react'

const query = '(prefers-reduced-motion: reduce)'

function subscribe(cb: () => void) {
  const mq = window.matchMedia(query)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

// ?movimento=reduzido força o modo, para conferir e para quem apresenta.
const FORCED = new URLSearchParams(location.search).get('movimento') === 'reduzido'
if (FORCED) document.documentElement.classList.add('reduced-motion')

/** true quando o sistema pede movimento reduzido: o voo vira transição breve. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => FORCED || window.matchMedia(query).matches, () => false)
}
