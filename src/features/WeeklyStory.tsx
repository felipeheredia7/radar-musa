import { useEffect, useRef, useState } from 'react'
import { useModalFocus } from '../hooks/useModalFocus'
import { downloadCanvas, renderWeekly, type WeeklyInput } from '../pieces/render'

/** Prévia e download do "Meu radar da semana". */
export function WeeklyStory({ input, onClose }: { input: WeeklyInput; onClose: () => void }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  useModalFocus(rootRef, onClose)

  useEffect(() => {
    let alive = true
    renderWeekly(input).then((c) => alive && setCanvas(c))
    return () => {
      alive = false
    }
  }, [input])

  return (
    <div ref={rootRef} className="phone-backdrop" role="dialog" aria-modal="true" aria-label="Meu radar da semana" onClick={onClose}>
      <figure className="weekly" onClick={(e) => e.stopPropagation()}>
        {canvas ? <img src={canvas.toDataURL('image/png')} alt={`Meu radar da semana: ${input.cityName}`} /> : <div className="story-card__ph" />}
        <figcaption>Story 1080 × 1920 · sem nomes de parceiros, clientes ou endereços</figcaption>
      </figure>
      <div className="weekly__actions" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn-gold" disabled={!canvas} onClick={() => canvas && downloadCanvas(canvas, 'meu-radar-da-semana-demo.png')}>
          Baixar PNG
        </button>
        <button type="button" className="btn-ghost" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  )
}
