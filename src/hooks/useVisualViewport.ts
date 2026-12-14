import { useLayoutEffect } from 'react'

// O Safari pode deslocar a janela visual sem mudar 100dvh ao exibir o teclado.
// Não interferir no zoom manual nem redimensionar o mapa por causa do teclado.
export function revealField() {
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || !field.matches('input, select, textarea')) return
  const list = field.closest<HTMLElement>('.sheet__content, .drawer__content')
  if (!list) return
  const bounds = list.getBoundingClientRect()
  const rect = field.getBoundingClientRect()
  if (rect.bottom > bounds.bottom - 12 || rect.top < bounds.top + 12) {
    list.scrollTop += rect.top - bounds.top - Math.max(12, (bounds.height - rect.height) / 2)
  }
}

export function useVisualViewport() {
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    let frame = 0
    function reset() {
      root.removeAttribute('data-keyboard')
      root.style.removeProperty('--visible-h')
      root.style.removeProperty('--visible-y')
    }
    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!viewport || viewport.scale !== 1 || window.innerHeight - viewport.height < 100) {
          reset()
          return
        }
        root.setAttribute('data-keyboard', '')
        root.style.setProperty('--visible-h', viewport.height + 'px')
        root.style.setProperty('--visible-y', viewport.offsetTop + 'px')
        frame = requestAnimationFrame(revealField)
      })
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    document.addEventListener('focusin', update)
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      document.removeEventListener('focusin', update)
      reset()
    }
  }, [])
}
