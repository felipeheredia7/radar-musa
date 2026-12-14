import { useSyncExternalStore } from 'react'

function media(query: string) {
  const mq = window.matchMedia(query)
  const subscribe = (cb: () => void) => {
    mq.addEventListener('change', cb)
    return () => mq.removeEventListener('change', cb)
  }
  return function useMedia() {
    return useSyncExternalStore(subscribe, () => mq.matches, () => false)
  }
}

/** true no celular: a gaveta lateral vira folha inferior (seção 3). */
export const useNarrow = media('(max-width: 767px)')
export const useInlinePreview = media('(max-width: 1000px), (max-height: 600px)')
