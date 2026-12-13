import type { BusinessSegment } from '../providers/types'

export const SEGMENT_LABEL: Record<BusinessSegment, string> = {
  salao: 'Salão de beleza',
  esmalteria: 'Esmalteria',
  estudio_beleza: 'Estúdio de beleza',
  maquiagem: 'Maquiadora',
  sobrancelha: 'Estúdio de sobrancelha',
  academia: 'Academia',
  estudio_treino: 'Estúdio de treino',
  loja_esportiva: 'Loja esportiva',
}

/** Traços SVG (viewBox 24) de cada segmento: pino do mapa e lista de parceiros. */
export const SEGMENT_ICON: Record<BusinessSegment, string> = {
  // tesoura
  salao:
    '<circle cx="7" cy="17" r="2.6"/><circle cx="17" cy="17" r="2.6"/><path d="M8.8 15.2 17 5M15.2 15.2 7 5"/>',
  // frasco de esmalte
  esmalteria: '<rect x="8" y="10" width="8" height="10" rx="2"/><path d="M10 10V6h4v4M11 4h2"/>',
  // brilho
  estudio_beleza: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  maquiagem: '<path d="M9 21V11l3-7 3 7v10z"/><path d="M9 14h6"/>',
  sobrancelha: '<path d="M3 13c4-5 12-6 18-2"/><circle cx="12" cy="16" r="2.4"/>',
  // haltere
  academia: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  // corrida
  estudio_treino: '<circle cx="14" cy="5" r="2"/><path d="M8 21l3-6 3 2v4M10 11l3-3 3 3 3 1M11 15l-4-1"/>',
  loja_esportiva: '<path d="M6 8h12l-1 12H7z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
}
