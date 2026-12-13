import { demoLabelFor, useIsLiveCity } from '../providers/googleAds'
import { useRadar } from '../state/store'

/**
 * Selo obrigatório em toda a experiência de demonstração (seção 1, regra da gravação).
 * Com buscas reais carregadas para a cidade, avisa que só locais e clientes são fictícios.
 * `plain`: página pública da oferta, que não mostra buscas.
 * `realPlaces`: o bairro mostrado tem locais reais (Overture).
 */
export function DemoBadge({ className = '', plain = false, realPlaces = false }: { className?: string; plain?: boolean; realPlaces?: boolean }) {
  const code = useRadar((s) => s.cityCode)
  const live = useIsLiveCity(plain ? null : code)
  return (
    <div className={`demo-badge ${className}`} role="status">
      <span className="demo-badge__dot" aria-hidden="true" />
      {demoLabelFor(live ? code : null, !plain && realPlaces)}
    </div>
  )
}
