import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { animate, motion, useMotionValue } from 'motion/react'
import { revealField } from '../hooks/useVisualViewport'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { nearestStop, nextSnap, sheetStops, type Snap } from './sheetGeometry'

interface Props {
  narrow: boolean
  label: string
  header?: ReactNode
  children: ReactNode
  onSize: (s: { right: number; bottom: number; top: number }) => void
  sectionKey: string
  selection: string | null
}

type Drag = { id: number; start: number; height: number; last: number; time: number; velocity: number; moved: boolean }

export function Panel({ narrow, label, header, children, onSize, sectionKey, selection }: Props) {
  const panel = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const stops = useRef(sheetStops(0, 0, 0, 0))
  const [snap, setSnap] = useState<Snap>(selection ? 2 : 1)
  const height = useMotionValue(0)
  const reduced = useReducedMotion()
  const settle = useCallback((index: Snap) => {
    setSnap(index)
    const to = stops.current[index]
    if (reduced) height.jump(to)
    else animate(height, to, { type: 'spring', stiffness: 480, damping: 42, restDelta: 0.5 })
  }, [height, reduced])

  // A área rolável sempre termina na borda da tela, inclusive com o teclado
  // aberto. Transladar uma folha de altura fixa esconderia o fim da lista.
  useLayoutEffect(() => {
    const el = panel.current!
    const app = el.closest<HTMLElement>('.app')!
    const bar = app.querySelector<HTMLElement>('.local-top')!
    function measure() {
      const top = bar.offsetTop + bar.offsetHeight + 8
      if (!narrow) {
        onSize({ top, right: app.clientWidth - el.offsetLeft + 8, bottom: 0 })
        return
      }
      const editing = document.documentElement.hasAttribute('data-keyboard')
      const safeBottom = parseFloat(getComputedStyle(el).paddingBottom)
      const next = sheetStops(app.clientHeight, editing ? 0 : top, head.current!.offsetHeight + 1, safeBottom)
      if (next.some((v, i) => v !== stops.current[i])) {
        drag.current = null
        stops.current = next
        height.jump(next[editing ? 2 : snap])
      }
      onSize({ top, right: 0, bottom: next[snap === 0 ? 0 : 1] })
    }
    const applyHeight = (h: number) => { el.style.height = narrow ? h + 'px' : 'auto' }
    const unsubscribe = height.on('change', applyHeight)
    measure()
    applyHeight(height.get())
    const ro = new ResizeObserver(measure)
    const fieldObserver = new ResizeObserver(revealField)
    fieldObserver.observe(content.current!)
    ro.observe(app)
    ro.observe(bar)
    if (narrow) ro.observe(head.current!)
    else ro.observe(el)
    return () => {
      ro.disconnect()
      fieldObserver.disconnect()
      unsubscribe()
    }
  }, [narrow, snap, height, onSize])

  const reveal = useEffectEvent(() => {
    if (narrow && selection) settle(2)
    else if (narrow && snap === 0) settle(1)
  })
  useLayoutEffect(() => {
    if (!content.current?.querySelector('.is-open')) content.current!.scrollTop = 0
  }, [sectionKey])
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => reveal())
    return () => cancelAnimationFrame(frame)
  }, [sectionKey, selection, narrow])

  const start = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    height.stop()
    drag.current = { id: e.pointerId, start: e.clientY, height: height.get(), last: e.clientY, time: e.timeStamp, velocity: 0, moved: false }
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dy = d.start - e.clientY
    if (!d.moved && Math.abs(dy) < 5) return
    d.moved = true
    if (e.timeStamp > d.time) d.velocity = (d.last - e.clientY) / (e.timeStamp - d.time)
    d.last = e.clientY
    d.time = e.timeStamp
    const [low, , high] = stops.current
    height.set(Math.max(low, Math.min(high, d.height + dy)))
  }
  const end = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const velocity = e.timeStamp - d.time < 90 ? d.velocity : 0
    if (e.type === 'pointercancel') settle(snap)
    else if (d.moved) settle(nearestStop(stops.current, height.get(), velocity))
    else toggle()
  }
  const toggle = () => settle(nextSnap(stops.current, snap))

  return (
    <motion.aside
      ref={panel}
      className={narrow ? 'sheet glass-wine' : 'drawer glass-wine'}
      aria-label={label}
      initial={{ opacity: 0, y: narrow ? 18 : 0, x: narrow ? 0 : 24 }}
      animate={{ opacity: 1, y: 0, x: 0 }}
      transition={{ duration: reduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      {narrow && (
        <div className="sheet__head" ref={head}>
          <button
            type="button"
            className="sheet__handle"
            aria-label={snap === 2 ? 'Recolher painel' : 'Expandir painel'}
            aria-expanded={snap !== 0}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onClick={(e) => { if (e.detail === 0) toggle() }}
          >
            <span />
          </button>
          <div onClick={() => { if (!snap) settle(1) }}>{header}</div>
        </div>
      )}
      <div ref={content} className={narrow ? 'sheet__content' : 'drawer__content'} inert={narrow && snap === 0}>
        {children}
      </div>
    </motion.aside>
  )
}
