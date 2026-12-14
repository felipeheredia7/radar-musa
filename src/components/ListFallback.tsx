import { AccountContext } from '../cloud/account'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Scenario } from '../data/scenarios'
import type { Business, Municipality } from '../providers/types'
import { areaName, territoryCache, useDistricts } from '../providers/territory'
import { countByDistrict, placesProvider, useCityPlaces } from '../providers/overture'
import { DistrictPicker } from './DistrictPicker'
import { analyzeCity } from '../engine/analysis'
import { useLiveScenario } from '../providers/googleAds'
import { isCompatible, partnerCountByProduct, rankCandidates, type PartnerStatus } from '../engine/partners'
import { MIN_PEOPLE } from '../engine/suppression'
import { useOps } from '../state/ops'
import { useRadar } from '../state/store'
import { ProposalView } from '../features/ProposalView'
import { PhonePreview } from '../features/OfferPage'
import { useCustomers } from '../features/useCustomers'
import { Brand } from './Brand'
import { CitySearch } from './CitySearch'
import { RankingList } from './RankingList'
import { PartnerList } from './PartnerList'

const STATUS: Partial<Record<PartnerStatus, string>> = {
  ativo: 'Parceria ativa',
  abordado: 'Abordado',
  reservado: 'Reservado para você',
  retorno: 'Retorno agendado',
  recusou: 'Recusou',
}

/**
 * Caminho sem WebGL (seção 3) e modo lista (seção 9: "Fluxo também funciona em lista").
 * Os mesmos dados e as mesmas ações do mapa: produto, bairro, parceiros, proposta e clientes.
 * Também abre com ?modo=lista, para conferência e acessibilidade.
 */
export function ListFallback({ scenario, initial, reason }: { scenario: Scenario; initial: Municipality | null; reason: 'webgl' | 'escolha' }) {
  const logout = useContext(AccountContext)
  const [city, setCity] = useState<Municipality | null>(initial)
  const live = useLiveScenario(scenario, city)
  const analysis = useMemo(() => (city ? analyzeCity(live, city.code) : null), [live, city])
  const [productId, setProductId] = useState<string | null>(null)
  const pid = productId ?? analysis?.ranking.leaderId ?? scenario.products[0]?.id ?? null
  const product = scenario.products.find((p) => p.id === pid) ?? null
  const [saleMode, setSaleMode] = useState<'estoque' | 'afiliada'>('estoque')
  const districtsFc = useDistricts(city?.code)
  const districts = (districtsFc?.features ?? []).map((f) => String(f.properties?.name)).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const [district, setDistrict] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [proposal, setProposal] = useState<string | null>(null)
  const [phoneToken, setPhoneToken] = useState<string | null>(null)
  const preview = useRef<HTMLElement>(null)
  useEffect(() => {
    if (proposal) preview.current?.scrollIntoView({ block: 'start' })
  }, [proposal])
  const partners = useOps((s) => s.partners)
  const places = useMemo(() => placesProvider(), [])
  const cityPlaces = useCityPlaces(city?.code ?? null)
  const placeCounts = useMemo(() => countByDistrict(cityPlaces, (product?.partnerSegments ?? []).map((s) => s.segment)), [cityPlaces, product])

  useEffect(() => {
    if (!city || !district) return
    const ctrl = new AbortController()
    places
      .findBusinesses({ kind: 'district', municipalityCode: city.code, districtName: district }, [], ctrl.signal)
      .then((list) => !ctrl.signal.aborted && setBusinesses(list))
    return () => ctrl.abort()
  }, [city, district, places])

  const allCandidates = useMemo(() => (product ? rankCandidates(product, businesses) : []), [product, businesses])
  const candidates = useMemo(() => allCandidates.slice(0, 12), [allCandidates])
  const counts = district ? partnerCountByProduct(scenario.products, businesses) : null
  const proposalPartner = businesses.find((b) => b.id === proposal) ?? null

  const [days, setDays] = useState<30 | 90>(30)
  const customers = useCustomers(scenario, city?.code ?? '', days)

  const pickCity = (m: Municipality | null) => {
    setCity(m)
    setProductId(null)
    setDistrict(null)
    setBusinesses([])
    setSelected(null)
    setProposal(null)
    if (m) useRadar.getState().setCity(m.code)
  }
  const pickProduct = (id: string) => {
    const next = scenario.products.find((p) => p.id === id)!
    setProductId(id)
    // Mesma regra do mapa: um cartão incompatível aberto se fecha.
    const open = businesses.find((b) => b.id === selected)
    if (open && !isCompatible(next, open)) setSelected(null)
    if (proposalPartner && !isCompatible(next, proposalPartner)) setProposal(null)
  }

  return (
    <div className="list-mode grain">
      <header className="list-mode__top">
        <Brand />
        <button type="button" className="btn-ghost account-exit" onClick={logout}>Sair da conta</button>
      </header>
      <main className="list-mode__main">
        <h1 className="list-mode__title">
          Onde vou <span className="metal-text">vender hoje?</span>
        </h1>
        {reason === 'webgl' ? null : (
          <a className="btn-ghost list-mode__map" href={location.pathname}>
            Ver no mapa
          </a>
        )}
        <CitySearch territory={territoryCache} value={city} onChange={pickCity} />

        {city && (
          <>
            <section className="list-mode__section" aria-labelledby="ls-what">
              <h2 id="ls-what">O que testar em {city.name}</h2>
              <RankingList scenario={live} cityCode={city.code} cityName={city.name} selectedId={pid} onSelect={pickProduct} />
            </section>

            <section className="list-mode__section" aria-labelledby="ls-where">
              <h2 id="ls-where">Onde divulgar {product ? product.shortName : ''}</h2>
              <fieldset className="segmented">
                <legend>Forma de venda</legend>
                {(['estoque', 'afiliada'] as const).map((m) => (
                  <label key={m} className={saleMode === m ? 'is-on' : undefined}>
                    <input type="radio" name="ls-sale-mode" checked={saleMode === m} onChange={() => setSaleMode(m)} />
                    {m === 'estoque' ? 'Estoque local' : 'Afiliada'}
                  </label>
                ))}
              </fieldset>
              {districts.length ? (
                <DistrictPicker
                  names={districts}
                  suggested={[
                    ...customers.districts,
                    ...[...placeCounts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n),
                  ].filter((n, i, a) => a.indexOf(n) === i).slice(0, 4)}
                  value={district}
                  onChange={(d) => {
                    setDistrict(d)
                    setSelected(null)
                    setProposal(null)
                  }}
                  counts={placeCounts}
                  badge={district && counts && product ? `${counts[product.id]} parceiros` : null}
                />
              ) : (
                <p className="list-mode__note">Ainda não temos os bairros de {city.name}.</p>
              )}
              {product && district && (
                <>
                  <p className="partners-title" aria-live="polite">
                    {allCandidates.length > candidates.length ? `${candidates.length} de ${allCandidates.length} lugares` : `${candidates.length} ${candidates.length === 1 ? 'lugar' : 'lugares'}`} para {product.shortName} em {areaName(district, city.name)}
                  </p>
                  {candidates.length ? (
                    <PartnerList
                      cityName={city.name}
                      product={product}
                      district={district}
                      candidates={candidates}
                      selectedId={selected}
                      saleMode={saleMode}
                      onSelect={setSelected}
                      onPropose={setProposal}
                      statusLabel={(id) => (partners[id] ? (STATUS[partners[id].status] ?? null) : null)}
                    />
                  ) : (
                    <p className="list-mode__note">Nenhum estabelecimento compatível aqui. Tente outro produto ou outro bairro.</p>
                  )}
                </>
              )}
            </section>

            {product && proposalPartner && (
              <section ref={preview} className="list-mode__section list-mode__proposal" aria-label="Proposta">
                <ProposalView
                  scenario={scenario}
                  product={product}
                  partner={proposalPartner}
                  saleMode={saleMode}
                  onSaleMode={setSaleMode}
                  onBack={() => setProposal(null)}
                  onClose={() => setProposal(null)}
                  onTestAsCustomer={setPhoneToken}
                />
              </section>
            )}

            <section className="list-mode__section" aria-labelledby="ls-cust">
              <h2 id="ls-cust">Minhas clientes</h2>
              <fieldset className="segmented">
                <legend>Período</legend>
                {([30, 90] as const).map((d) => (
                  <label key={d} className={days === d ? 'is-on' : undefined}>
                    <input type="radio" name="ls-period" checked={days === d} onChange={() => setDays(d)} />
                    Últimos {d} dias
                  </label>
                ))}
              </fieldset>
              {customers.districts.length ? (
                <div className="list-mode__scroll"><table className="list-mode__table">
                  <caption>Pessoas distintas por bairro e produto. Grupos com menos de {MIN_PEOPLE} pessoas ficam ocultos.</caption>
                  <thead>
                    <tr>
                      <th scope="col">Bairro</th>
                      <th scope="col">Produto</th>
                      <th scope="col">Interessadas</th>
                      <th scope="col">Compradoras</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.cells
                      .filter((c) => c.interested != null || c.buyers != null)
                      .sort((a, b) => a.district.localeCompare(b.district) || (b.buyers ?? -1) - (a.buyers ?? -1))
                      .map((c) => (
                        <tr key={`${c.district}|${c.productId}`}>
                          <th scope="row">{c.district}</th>
                          <td>{scenario.products.find((p) => p.id === c.productId)?.shortName}</td>
                          <td>{c.interested ?? `menos de ${MIN_PEOPLE}`}</td>
                          <td>{c.buyers ?? `menos de ${MIN_PEOPLE}`}</td>
                        </tr>
                      ))}
                  </tbody>
                </table></div>
              ) : (
                <p className="list-mode__note">Sua carteira ainda não tem clientes com bairro informado em {city.name}.</p>
              )}
            </section>
          </>
        )}
      </main>
      {phoneToken && <PhonePreview token={phoneToken} onClose={() => setPhoneToken(null)} />}
    </div>
  )
}
