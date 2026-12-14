import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import './styles/proposal.css'
import { Gate } from './cloud/Gate'
import { Brand } from './components/Brand'

// A autenticação e o link público não precisam carregar o mapa e os municípios.
const App = lazy(() => import('./App'))
const OfferPage = lazy(() => import('./features/OfferPage').then((m) => ({ default: m.OfferPage })))
const offer = location.pathname.match(/^\/p\/([a-z0-9]{6,32})\/?$/)

export function Root() {
  return (
    <Suspense fallback={<div className="loading" role="status"><Brand />Carregando…</div>}>
      {offer ? <div className="offer-route grain"><OfferPage token={offer[1]} /></div> : <Gate><App /></Gate>}
    </Suspense>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)
