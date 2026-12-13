import { demoLabelFor, useIsLiveCity, type PlacesShown } from '../providers/googleAds'
import { useRadar } from '../state/store'

/**
 * Selo obrigatório em toda a experiência de demonstração (seção 1, regra da gravação).
 * Com buscas reais carregadas para a cidade, avisa que só locais e clientes são fictícios.
 * `plain`: página pública da oferta, que não mostra buscas.
 * `places`: o que está na tela: locais reais (Overture), os fictícios da cena ou nenhum local.
 */
export function DemoBadge({ className = '', plain = false, places = 'fictional' }: { className?: string; plain?: boolean; places?: PlacesShown }) {
  const code = useRadar((s) => s.cityCode)
  const live = useIsLiveCity(plain ? null : code)
  return (
    <div className={`demo-badge ${className}`} role="status">
      <span className="demo-badge__dot" aria-hidden="true" />
      {demoLabelFor(live ? code : null, plain ? 'fictional' : places)}
    </div>
  )
}
