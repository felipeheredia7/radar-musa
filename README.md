# Radar Musa · MSA

Demonstração P0 do Radar Musa: globo 3D, voo até a cidade, troca de produto com a câmera parada,
parceiros por bairro, proposta, aceite simulado, Story, link e QR, fila Hoje e Minhas clientes.
Todos os dados são fictícios e a interface mostra **Demonstração · dados fictícios** em todas as telas e peças.

## Como rodar

```powershell
cd D:\Claude\MSA\radar-musa
npm install
npm run dev
```

Abre em `http://localhost:5173`. Para a versão de produção: `npm run build` e `npm run preview`.

Testes, tipos e lint:

```powershell
npm test
npx tsc -b
npm run lint
```

## Atalhos para apresentar e conferir

| Endereço | O que faz |
|---|---|
| `/` | Primeira visita abre no globo; a partir da segunda, abre em **Hoje**. |
| `/?modo=lista` | Fluxo completo em lista (também usado quando falta WebGL). |
| `/?cenario=v1` | Referência v1 do copywriter (P01–P05). |
| `/?movimento=reduzido` | Força o modo de movimento reduzido. |
| `/?mapa=offline` | Simula a queda do servidor do mapa de fundo. |
| `/?locais=demo` | Só a base fictícia de locais (o padrão mostra locais reais do Overture fora do bairro da cena). |
| `/?buscas=demo` | Volta às buscas fictícias do cenário MSA (o padrão usa as buscas reais do Google Ads). |
| `/p/{token}` | Página pública da oferta (abre sem login). |

**Reiniciar demonstração** fica no fim do painel **Hoje**: volta ao estado inicial, ao globo e aos mesmos resultados.

## Configuração

Copie `.env.example` para `.env`. Nenhuma chave é necessária na demonstração.

- `VITE_DEMO_BASE_URL` — endereço público usado no link e no QR (padrão: o endereço atual). Para o QR abrir num
  celular de verdade, o app precisa estar publicado e esta variável apontar para ele. A hospedagem precisa devolver
  `index.html` para `/p/*`.
- `GOOGLE_ADS_*` — buscas reais, o padrão do app (decisão para a gravação do webinário). O servidor do Vite (dev e `preview`) expõe `POST /api/buscas`
  e `GET /api/buscas/status`; as credenciais ficam no servidor e nunca vão ao navegador. API v26, sem developer
  token (o acesso vem do nível Básico do projeto no Google Cloud). Cada cidade fica 30 dias em cache em
  `.cache/buscas/`; se o Google falhar, vale o cache anterior e, sem cache, o app volta às buscas do cenário com o
  selo "dados fictícios" e avisa nas etapas. Para a gravação, abra as cidades da cena uma vez antes (Porto Alegre,
  Caxias do Sul e Gramado já estão em cache desde 13/12/2026). O selo só diz "Buscas reais" quando os números da
  cidade vieram do Google; as peças exportadas (Story, balcão, semana) não mostram buscas e mantêm "dados fictícios".
  O volume de um produto é a soma mês a mês dos seus termos (`catalog.keywords`), com variantes próximas contadas uma vez.

## O que é real, o que é simulado

**Real:** municípios, populações e contornos do IBGE; bairros do OpenStreetMap (ODbL); mapa OpenFreeMap; regras do
motor (tendência, ranking, cobertura, supressão de grupos pequenos, eventos idempotentes, pedidos líquidos,
importação de CSV); geração de Story, QR e link; fotos do catálogo Velmora.

**Real (padrão):** volume mensal de buscas por produto e cidade (Google Ads, últimos 12 meses); estabelecimentos
parceiros do Overture Places (release 2026-11-18.0, CDLA Permissive 2.0) em todos os bairros, exceto o da cena
(Moinhos de Vento segue fictício para a gravação). Bairros do OpenStreetMap: 94 em Porto Alegre, 81 em Caxias do
Sul e 26 em Gramado. Locais reais: 4.535, 1.620 e 130, em `public/locais/{ibge}.json`.

**Atualizar ou incluir uma cidade:** baixe os bairros (Overpass, `admin_level=10`) e os locais
(`overturemaps download --bbox=… -t place -f geojsonseq`), depois rode `scripts/osm_bairros.py` e
`scripts/overture_locais.py` (precisam de `shapely`; o `pip install overturemaps` já traz). O comando
`overturemaps` termina o download mas às vezes não fecha sozinho: confira o arquivo `.state` e encerre o processo.
O mapeamento de categorias está em `BY_TAXONOMY` no script; barbearias, tatuagem e lojas de cosméticos ficam de fora.

**Simulado:** buscas por produto com `?buscas=demo` (cenário MSA), os cinco estabelecimentos de Moinhos de Vento (bairro da cena), o histórico de
clientes, as duas mensagens de clientes de hoje, o aceite e o envio pelo WhatsApp (desativado).

**Falta para o piloto:** hospedar a rota `/api/buscas` junto do app publicado; login e isolamento por aluna
(Supabase + RLS); reserva atômica no servidor;
registro manual de conversas e pedidos; hospedagem pública para o QR.
