import type { BusinessSegment } from '../../providers/types'
import type { Product, ProductVariant } from '../scenarios/types'
import data from './velmora-variants.json'

// Catálogo padrão do Radar Musa: as 13 linhas da loja Velmora (velmorabr.com).
// Cada linha junta os sabores ou cores do mesmo produto, porque a busca é pelo produto,
// não pela variação. Só estes produtos entram na leitura de demanda.
// Segmentos de parceiros e propostas são hipóteses comerciais editáveis (seção 5).

type Line = Omit<Product, 'image' | 'catalog'> & { description: string; keywords: string[] }

const seg = (...list: BusinessSegment[]) => list.map((segment, i) => ({ segment, priority: i + 1 }))

const lines: Line[] = [
  {
    id: 'VEL-BS-DGI',
    family: 'body-splash',
    name: 'Body Splash Domma Glammor Intense',
    shortName: 'Body Splash',
    partnerSegments: seg('salao', 'esmalteria', 'estudio_beleza'),
    partnerPitch: 'Uma opção de presente no Status, com atendimento pela vendedora.',
    illustration: 'splash',
    description: 'Fragrância corporal Domma Glam\'mor Intense em frasco spray de 200ml.',
    keywords: ['body splash', 'body splash feminino', 'body splash domma', 'body splash glammor'],
  },
  {
    id: 'VEL-GL-DOM',
    family: 'gloss',
    name: 'Domma Gloss Labial',
    shortName: 'Gloss',
    partnerSegments: seg('maquiagem', 'sobrancelha', 'salao', 'estudio_beleza'),
    partnerPitch: 'Uma vitrine de acabamentos e link para consultar a opção disponível.',
    illustration: 'gloss',
    description: 'Gloss labial Domma de 5,5g nas cores Vermelho, Chocolate e Magic Blue + pH.',
    keywords: ['gloss labial', 'gloss domma', 'gloss que muda de cor', 'gloss labial vermelho', 'gloss labial marrom'],
  },
  {
    id: 'VEL-CR-GUM',
    family: 'creatina',
    name: 'Creatina Gummy',
    shortName: 'Creatina Gummy',
    partnerSegments: seg('academia', 'estudio_treino', 'loja_esportiva'),
    partnerPitch: 'Uma apresentação do formato em goma e canal para consultar o produto.',
    illustration: 'gummy',
    description: 'Creatina em pastilhas de goma, 3g por porção, nos sabores tutti-frutti e abacaxi.',
    keywords: ['creatina gummy', 'creatina em goma', 'creatina gomas', 'goma de creatina'],
  },
  {
    id: 'VEL-CG-GYM',
    family: 'creatina',
    name: 'CreaGym',
    shortName: 'CreaGym',
    partnerSegments: seg('academia', 'estudio_treino', 'loja_esportiva'),
    partnerPitch: 'Uma apresentação da creatina com magnésio e Q10 e canal para consultar o produto.',
    illustration: 'gummy',
    description: 'Creatina monohidratada com magnésio bisglicinato e coenzima Q10, sabores morango e tangerina.',
    keywords: ['creagym', 'creatina com magnésio', 'creatina saborizada', 'creatina com coenzima q10'],
  },
  {
    id: 'VEL-VB-DRK',
    family: 'velmo-black',
    name: 'Velmo Black Drink',
    shortName: 'Velmo Black Drink',
    partnerSegments: seg('academia', 'estudio_treino', 'estudio_beleza'),
    partnerPitch: 'Uma apresentação do drink em pó para a rotina e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Drink em pó com cúrcuma e psyllium, 30 porções, sabores morango e tangerina.',
    keywords: ['velmo black drink', 'velmo black', 'drink com psyllium', 'drink de cúrcuma e psyllium'],
  },
  {
    id: 'VEL-VB-CAP',
    family: 'velmo-black',
    name: 'Velmo Black Burns Caps',
    shortName: 'Velmo Black Caps',
    partnerSegments: seg('academia', 'estudio_treino'),
    partnerPitch: 'Uma apresentação do suplemento em cápsulas e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Suplemento alimentar em cápsulas, pote com 60 unidades.',
    keywords: ['velmo black caps', 'velmo black cápsulas', 'velmo burns caps'],
  },
  {
    id: 'VEL-VP-PSB',
    family: 'velmo-black',
    name: 'Velmo Power SB',
    shortName: 'Velmo Power SB',
    partnerSegments: seg('academia', 'estudio_treino', 'estudio_beleza'),
    partnerPitch: 'Uma apresentação do pó com fibras para a rotina e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Pó para bebida com cromo, cúrcuma, inulina e psyllium, 30 porções, sabor morango.',
    keywords: ['velmo power sb', 'velmo power', 'psyllium com inulina', 'bebida com psyllium'],
  },
  {
    id: 'VEL-SK-FIT',
    family: 'colageno',
    name: 'Skin Fit Colágeno Fitness',
    shortName: 'Skin Fit',
    partnerSegments: seg('academia', 'estudio_treino', 'estudio_beleza'),
    partnerPitch: 'Uma apresentação do colágeno para quem treina e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Colágeno em pó com cafeína e taurina, sabor maracujá.',
    keywords: ['skin fit colágeno', 'colágeno fitness', 'colágeno com cafeína', 'colágeno em pó sabor maracujá'],
  },
  {
    id: 'VEL-HH-CAP',
    family: 'cabelo',
    name: 'HeyHair para Cabelos',
    shortName: 'HeyHair',
    partnerSegments: seg('salao', 'estudio_beleza', 'esmalteria'),
    partnerPitch: 'Uma indicação de cuidado de dentro para fora e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Cápsulas com biotina, zinco, vitamina C e vitamina B2 para cabelo, pele e unhas.',
    keywords: ['heyhair', 'vitamina para cabelo', 'biotina para cabelo', 'suplemento para cabelo e unhas'],
  },
  {
    id: 'VEL-CL-GLW',
    family: 'corpo',
    name: 'CeluGlow Creme Anticelulite',
    shortName: 'CeluGlow',
    partnerSegments: seg('estudio_beleza', 'academia', 'estudio_treino'),
    partnerPitch: 'Uma indicação de cuidado com a pele para a rotina e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Creme anticelulite com nicotinato de metila e nano Q10.',
    keywords: ['celuglow', 'creme anticelulite', 'creme para celulite', 'creme redutor de celulite'],
  },
  {
    id: 'VEL-CM-GEL',
    family: 'corpo',
    name: 'Calminol Gel Creme para Massagem',
    shortName: 'Calminol',
    partnerSegments: seg('estudio_treino', 'academia', 'estudio_beleza'),
    partnerPitch: 'Uma opção para o pós-treino e a massagem, com canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Gel creme refrescante com copaíba, cânfora, mentol, arnica e calêndula.',
    keywords: ['calminol', 'gel para massagem', 'gel de arnica', 'gel de copaíba', 'gel para dor muscular'],
  },
  {
    id: 'VEL-CZ-INT',
    family: 'intimo',
    name: 'Clarize Clareador Íntimo',
    shortName: 'Clarize',
    partnerSegments: seg('estudio_beleza', 'salao'),
    partnerPitch: 'Uma indicação discreta de cuidado íntimo e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Clareador íntimo com niacinamida, ácido hialurônico e óleo de girassol ozonizado.',
    keywords: ['clarize', 'clareador íntimo', 'clareador de virilha', 'clareamento íntimo'],
  },
  {
    id: 'VEL-QM-BEB',
    family: 'intimo',
    name: 'Quero+',
    shortName: 'Quero+',
    partnerSegments: seg('estudio_beleza', 'salao'),
    partnerPitch: 'Uma indicação discreta de bem-estar feminino e canal para consultar o produto.',
    illustration: 'bottle',
    description: 'Pó para bebida com goma xantana e feno-grego, sabor frutas vermelhas.',
    keywords: ['quero mais velmora', 'quero+ velmora', 'libido feminina', 'feno-grego para mulher'],
  },
]

const variantsByLine: Record<string, { image: string; variants: ProductVariant[] } | undefined> = data.lines

export const velmoraProducts: Product[] = lines.map(({ description, keywords, ...line }) => {
  const extra = variantsByLine[line.id]
  if (!extra) throw new Error(`Linha sem variantes no catálogo: ${line.id}`)
  return {
    ...line,
    image: extra.image,
    catalog: { source: data.source, description, keywords, variants: extra.variants },
  }
})
