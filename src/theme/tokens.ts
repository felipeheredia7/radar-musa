// Tokens de marca do Radar Musa (seção 3 do planejamento).
// Aproximações para interface: troque aqui quando chegar o manual de marca MSA.
// O mesmo objeto alimenta o CSS (variáveis) e o estilo do mapa.

export const color = {
  obsidian: '#080707', // fundo, oceano, espaço
  graphite: '#191516', // continentes, ruas, painéis
  plum: '#32191F', // superfícies translúcidas, fundo do Story
  wine: '#761629', // área ativa, detalhe do marcador
  gold: '#E5B658', // botão principal, seleção, órbita
  champagne: '#FFE5AE', // reflexo do metal, foco do teclado
  ivory: '#FFF7EE', // texto e números principais
  rose: '#F2A1B4', // contorno de áreas de clientes
} as const

export const motion = {
  sweepMs: 650, // varredura do ponteiro
  flyMinMs: 2400,
  flyMaxMs: 3200,
  markerOutMs: 150,
  markerInMs: 280,
} as const

export const layout = {
  drawerMin: 360,
  drawerMax: 400,
  touchTarget: 44,
} as const

export type ColorToken = keyof typeof color
