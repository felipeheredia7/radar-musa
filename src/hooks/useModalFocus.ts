import { useEffect, useEffectEvent, type RefObject } from 'react'

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])'

/**
 * Janela modal acessível: foco inicial, Tab preso dentro dela, Escape fecha
 * e o foco volta para quem abriu.
 */
export function useModalFocus(ref: RefObject<HTMLElement | null>, onClose: () => void, initial?: string) {
  const close = useEffectEvent(onClose)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const root = ref.current
    if (!root) return
    const first = (initial && root.querySelector<HTMLElement>(initial)) || root.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (!items.length) return
      const i = items.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey && i <= 0) {
        e.preventDefault()
        items[items.length - 1].focus()
      } else if (!e.shiftKey && i === items.length - 1) {
        e.preventDefault()
        items[0].focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [ref, initial])
}
