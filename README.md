# Radar Musa · MSA

Radar Musa: onde a revendedora Velmora deve vender. Globo 3D, voo até a cidade, buscas reais por produto,
parceiros reais por bairro, proposta, Story, link e QR, fila Hoje e Minhas clientes.
Publicado em https://radar-musa.vercel.app.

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

## Atalhos para conferir

| Endereço | O que faz |
|---|---|
| `/` | Primeira visita abre no globo; a partir da segunda, abre em **Hoje**. |
| `/?modo=lista` | Fluxo completo em lista (também usado quando falta WebGL). |
| `/?movimento=reduzido` | Força o modo de movimento reduzido. |
| `/?mapa=offline` | Simula a queda do servidor do mapa de fundo. |
| `/p/{token}` | Página pública da oferta (abre sem login). |

**Limpar dados deste aparelho** fica no fim do painel **Hoje**: apaga parceiros, campanhas, nome e WhatsApp guardados.

## Configuração

Copie `.env.example` para `.env` e preencha as credenciais do Google Ads e o projeto do Supabase
(`VITE_SUPABASE_URL` e a chave publicável `VITE_SUPABASE_PUBLISHABLE_KEY`).

- `VITE_DEMO_BASE_URL` — endereço público usado no link e no QR (padrão: o endereço atual).
- `GOOGLE_ADS_*` — buscas reais por produto e cidade. O servidor do Vite (dev e `preview`) e as funções da Vercel
  (`api/buscas`) expõem `POST /api/buscas` e `GET /api/buscas/status`; as credenciais ficam no servidor e nunca vão
  ao navegador. API v26, sem developer token (o acesso vem do nível Básico do projeto no Google Cloud). Localmente,
  cada cidade fica 30 dias em cache em `.cache/buscas/`. Na Vercel, as mesmas variáveis ficam nas configurações do
  projeto. Se o Google falhar, o app avisa e segue sem números de busca.
  O volume de um produto é a soma mês a mês dos seus termos (`catalog.keywords`), com variantes próximas contadas uma vez.

## De onde vêm os dados

- **Buscas:** Google Ads (Keyword Planner), últimos 12 meses completos, por município.
- **Municípios e contornos:** IBGE (Localidades e Malhas v3).
- **Bairros:** Overture Divisions (origem OpenStreetMap, ODbL), em `public/bairros/{ibge}.json`.
- **Salões, esmalterias, estúdios, academias e lojas esportivas:** Overture Places (CDLA Permissive 2.0), em
  `public/locais/{ibge}.json`, para todos os municípios do Brasil com algum local cadastrado.
- **Mapa:** OpenFreeMap, com dados do OpenStreetMap.
- **Produtos:** catálogo Velmora, mantido em `src/data/catalog/velmora.ts`.
- **Operação da revendedora** (perfil, estoque, parceiros, campanhas, pedidos de clientes e funil): Supabase,
  com login por link no e-mail e RLS (cada revendedora só vê os próprios dados). Esquema em `supabase/migrations`.
  A página pública `/p/{token}` lê a oferta pela função `offer_by_token`, sem login.

**Atualizar locais e bairros** (a cada release do Overture), com Python e `duckdb`:

```
python -I scripts/overture_brasil.py baixar <pasta_dados> [release]
python -I scripts/overture_brasil.py gerar <pasta_dados> public [release]
```

O primeiro passo lê o Overture direto do S3 público (sem chave) e a malha municipal do IBGE; o segundo cruza cada
local com o seu município e bairro. O mapeamento de categorias está em `BY_TAXONOMY` no script.

Os cenários `msa` e `v1` em `src/data/scenarios/` são dados fictícios usados só pelos testes do motor.

