import type { Product } from '../data/scenarios/types'
import type { Business, BusinessSegment } from '../providers/types'

// "Por que abordar?" por regras (seção 5). Usa só atributos aprovados do cadastro:
// não promete estoque, preço, público do local nem parceria fechada.

const PLACE: Record<BusinessSegment, string> = {
  salao: 'do salão',
  esmalteria: 'da esmalteria',
  estudio_beleza: 'do estúdio',
  maquiagem: 'da maquiadora',
  sobrancelha: 'do estúdio',
  academia: 'da academia',
  estudio_treino: 'do estúdio',
  loja_esportiva: 'da loja',
}

export type SaleModeKey = 'estoque' | 'afiliada'

export function whyApproach(product: Product, b: Business, mode: SaleModeKey): string {
  const place = PLACE[b.segment]
  const closing =
    mode === 'estoque'
      ? 'Você cuida do atendimento e combina a entrega.'
      : 'Você atende e envia o seu link de afiliada na conversa.'
  switch (product.family) {
    case 'body-splash':
      return `A divulgação pode entrar no Status ${place} como sugestão de presente. ${closing}`
    case 'gloss':
      return `Uma vitrine de acabamentos no Status ${place}, com um link para a cliente consultar a opção disponível. ${closing}`
    case 'creatina':
      return `Uma apresentação do formato em goma para quem frequenta o espaço ${place}, com um canal para consultar o produto. ${closing}`
    default:
      return `${product.partnerPitch} ${closing}`
  }
}
