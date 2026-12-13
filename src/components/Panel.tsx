import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useMotionValue } from 'motion/react'

// Gaveta lateral de 360–400 px no desktop; folha inferior com 25%, 55% e 90% no celular (seção 3).

const SNAPS = [0.25, 0.55, 0.9] as const

interface Props {
  narrow: boolean
  label: string
  header?: ReactNode // no celular, fica no topo da folha (produtos)
  children: ReactNode
  /** Altura ou largura ocupada na tela, para a câmera descontar da área útil. */
  onSize: (s: { right: number; bottom: number }) => void
  /** Pedido para expandir a folha (ex.: ao abrir uma ficha). */
  expandTo?: 0 | 1 | 2
}

export function Panel({ narrow, label, header, children, onSize, expandTo }: Props) {
  if (!narrow) return <SideDrawer label={label} onSize={onSize}>{children}</SideDrawer>
  return (
    <BottomSheet label={label} header={header} onSize={onSize} expandTo={expandTo}>
      {children}
    </BottomSheet>
  )
}

function SideDrawer({ label, children, onSize }: Pick<Props, 'label' | 'children' | 'onSize'>) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const report = () => onSize({ right: el.offsetWidth + 24, bottom: 0 })
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [onSize])
  return (
    <motion.aside
      ref={ref}
      className="drawer glass-wine"
      aria-label={label}
      initial={{ opacity: 0, x: 32 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 32, transition: { duration: 0.2 } }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.aside>
  )
}

function BottomSheet({ label, header, children, onSize, expandTo }: Omit<Props, 'narrow'>) {
  const [snap, setSnap] = useState<0 | 1 | 2>(1)
  const vh = () => window.innerHeight
  const full = () => vh() * SNAPS[2]
  const y = useMotionValue(full() - vh() * SNAPS[1])

  const goTo = (i: 0 | 1 | 2) => {
    setSnap(i)
    animate(y, full() - vh() * SNAPS[i], { type: 'spring', stiffness: 380, damping: 38 })
  }

  useEffect(() => {
    onSize({ right: 0, bottom: Math.round(vh() * SNAPS[Math.min(snap, 1)]) })
  }, [snap, onSize])

  useEffect(() => {
    if (expandTo != null && expandTo !== snap) goTo(expandTo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandTo])

  return (
    <motion.aside
      className="sheet glass-wine"
      aria-label={label}
      style={{ y, height: `${SNAPS[2] * 100}dvh` }}
      drag="y"
      dragConstraints={{ top: 0, bottom: full() - vh() * SNAPS[0] }}
      dragElastic={0.08}
      dragMomentum={false}
      onDragEnd={() => {
        const visible = full() - y.get()
        const nearest = SNAPS.map((s, i) => [Math.abs(vh() * s - visible), i] as const).sort((a, b) => a[0] - b[0])[0][1]
        goTo(nearest as 0 | 1 | 2)
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <button
        type="button"
        className="sheet__handle"
        aria-label={snap === 2 ? 'Recolher painel' : 'Expandir painel'}
        onClick={() => goTo(snap === 2 ? 0 : ((snap + 1) as 1 | 2))}
      >
        <span />
      </button>
      {header}
      <div className="sheet__content" onPointerDownCapture={(e) => e.stopPropagation()}>
        {children}
      </div>
    </motion.aside>
  )
}
