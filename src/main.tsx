import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import './styles/proposal.css'
import App from './App.tsx'
import { OfferPage } from './features/OfferPage'
import { Gate } from './cloud/Gate'

// /p/{token}: oferta pública, sem login. O resto do app pede a conta da revendedora.
const offer = location.pathname.match(/^\/p\/([a-z0-9]{6,32})\/?$/)

createRoot(document.getElementById('root')!).render(
  <StrictMode>{offer ? <div className="offer-route grain"><OfferPage token={offer[1]} /></div> : <Gate><App /></Gate>}</StrictMode>,
)
