import { useId } from 'react'
import type { Product } from '../data/scenarios/types'

/**
 * Silhuetas de embalagem sobre base de ouro escovado (seção 3).
 * São ilustrações de demonstração: trocar pelas fotos autorizadas do catálogo quando chegarem.
 */
export function ProductArt({ kind, size = 72 }: { kind: Product['illustration']; size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <svg viewBox="0 0 80 96" width={size} height={(size * 96) / 80} aria-hidden="true" className="product-art">
      <defs>
        <linearGradient id={`glass${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#4a1520" />
          <stop offset="0.35" stopColor="#8c2338" />
          <stop offset="0.55" stopColor="#c9506a" stopOpacity="0.9" />
          <stop offset="1" stopColor="#3a0f18" />
        </linearGradient>
        <linearGradient id={`metal${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#7a5a22" />
          <stop offset="0.45" stopColor="#FFE5AE" />
          <stop offset="1" stopColor="#9c7430" />
        </linearGradient>
        <linearGradient id={`ivory${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#d8cbbb" />
          <stop offset="0.5" stopColor="#FFF7EE" />
          <stop offset="1" stopColor="#c2b39f" />
        </linearGradient>
        <radialGradient id={`base${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#E5B658" stopOpacity="0.55" />
          <stop offset="1" stopColor="#E5B658" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="40" cy="88" rx="30" ry="6" fill={`url(#base${id})`} />
      <ellipse cx="40" cy="87" rx="20" ry="2.6" fill={`url(#metal${id})`} opacity="0.85" />
      {kind === 'splash' && (
        <g>
          <rect x="33" y="10" width="14" height="12" rx="2" fill={`url(#metal${id})`} />
          <rect x="36" y="20" width="8" height="6" fill={`url(#metal${id})`} />
          <rect x="22" y="25" width="36" height="61" rx="9" fill={`url(#glass${id})`} />
          <rect x="27" y="46" width="26" height="20" rx="3" fill={`url(#ivory${id})`} opacity="0.92" />
          <rect x="31" y="52" width="18" height="2.4" rx="1" fill="#761629" />
          <rect x="33" y="57" width="14" height="1.6" rx="0.8" fill="#761629" opacity="0.6" />
          <rect x="26" y="29" width="4" height="50" rx="2" fill="#fff" opacity="0.18" />
        </g>
      )}
      {kind === 'gloss' && (
        <g>
          <rect x="34" y="6" width="12" height="34" rx="5" fill={`url(#metal${id})`} />
          <rect x="31" y="38" width="18" height="48" rx="6" fill={`url(#glass${id})`} />
          <rect x="34" y="50" width="12" height="24" rx="2" fill={`url(#ivory${id})`} opacity="0.9" />
          <rect x="36.5" y="56" width="7" height="2" rx="1" fill="#761629" />
          <rect x="34" y="41" width="3" height="40" rx="1.5" fill="#fff" opacity="0.2" />
        </g>
      )}
      {kind === 'gummy' && (
        <g>
          <rect x="21" y="26" width="38" height="12" rx="3" fill={`url(#metal${id})`} />
          <rect x="18" y="36" width="44" height="50" rx="8" fill={`url(#ivory${id})`} />
          <rect x="18" y="48" width="44" height="22" fill="#32191F" />
          <rect x="24" y="54" width="32" height="2.6" rx="1.3" fill="#E5B658" />
          <rect x="28" y="60" width="24" height="1.8" rx="0.9" fill="#FFE5AE" opacity="0.7" />
          <rect x="22" y="39" width="4" height="44" rx="2" fill="#fff" opacity="0.35" />
        </g>
      )}
      {kind === 'bottle' && (
        <g>
          <rect x="34" y="12" width="12" height="14" rx="2" fill={`url(#metal${id})`} />
          <path d="M26 30 Q40 22 54 30 L56 84 Q40 88 24 84 Z" fill={`url(#glass${id})`} />
          <rect x="30" y="50" width="20" height="16" rx="2" fill={`url(#ivory${id})`} opacity="0.9" />
        </g>
      )}
    </svg>
  )
}
