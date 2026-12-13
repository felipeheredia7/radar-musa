import { useSyncExternalStore } from 'react'

const query = '(max-width: 767px)'

function subscribe(cb: () => void) {
  const mq = window.matchMedia(query)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

/** true no celular: a gaveta lateral vira folha inferior (seção 3). */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}
