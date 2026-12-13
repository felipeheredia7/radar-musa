# QA · Fase 7 · Radar Musa (demonstração P0)

Data: 13/12/2026 · Data fixa da demonstração: 10/12/2026 · Ambiente: Vite dev em `localhost:5173`, painel do navegador do app.
Automático: **54 testes passando** (motor, campanha, fila Hoje, reserva, QR), `tsc -b` limpo, lint sem erros, build de produção ok.

## Critérios de aceite (seção 11)

| # | Critério | Situação | Como foi conferido |
|---|---|---|---|
| 1 | Globo 3D, rotação, aproximação contínua, pular, caminho sem WebGL | ✅ | Navegador; `?modo=lista` agora tem o fluxo completo |
| 2 | Líderes BS / Creatina Gummy / Gloss; v1 P01–P03; CSV duas vezes = 11.300 | ✅ | Testes do motor |
| 3 | Troca BS → Creatina mantém bairro e câmera, 3 → 2 parceiros, cartão incompatível fecha | ✅ | Navegador: enquadramento idêntico antes e depois |
| 4 | Consulta municipal identificada; recuperação para território, estoque, parceiro, fonte | ✅ | Novo: aviso de estoque zerado com “Vender como afiliada”; novo: aviso quando o mapa de fundo cai |
| 5 | Conta nova vê estado inicial de Minhas clientes; demo suprime células pequenas | ✅ | Caxias: estado vazio; Rio Branco · Gloss: “menos de 5” |
| 6 | Proposta adapta modalidade; PNG legível; URL e QR resolvem a campanha; oferta pausada bloqueia | ✅ | Novo teste decodifica o QR; `/p/{token balcão}` mostra “Balcão · Ref. AU7K” |
| 7 | Clique isolado, pedido reprocessado, estorno, compradora com dois pedidos | ✅ | Testes do motor |
| 8 | Duas alunas não reservam o mesmo parceiro; isolamento entre contas | ✅ regra / ⏳ servidor | Novos testes de reserva; isolamento por conta nos testes de eventos. A garantia atômica e a RLS são do piloto |
| 9 | 1920 × 1080, 390 × 844 e 360 px preservam ação, legenda e selo da demo | ✅ | Medições no navegador, sem rolagem horizontal |
| 10 | Reinicia, sem serviços pagos, sem mensagens reais; fila de amanhã respeita retornos e recusas | ✅ | Reiniciar conferido; novo: “Ver fila de amanhã” |

## Cena de 90 segundos, duas vezes

Duas passadas completas com **Reiniciar demonstração** entre elas. Todos os resultados foram idênticos:
cidade `10.56/-30.1094/-51.1575`, bairro `15.32/-30.02346/-51.203205` (igual após trocar o produto),
Body Splash 2.400/mês, A-B-C → D-E → A-B-C, link `/p/dhs8wuz8q6`, Ref. AU7K, mensagem da cliente correta,
Minhas clientes “Body Splash 8 · Gloss 5”, “Oito clientes compraram Body Splash em Moinhos de Vento.”
Chegada à cidade em 4–5 s.

## Teclado, foco e movimento reduzido

- A cena inteira foi percorrida só com Tab, Enter e Escape, do globo ao Testar como cliente.
- Corrigido: o mapa vinha antes da pergunta na ordem de foco.
- Corrigido: o foco se perdia ao pousar na cidade, a cada etapa do painel e depois do Simular aceite.
- Corrigido: as prévias (celular e Meu radar da semana) não prendiam o foco nem o devolviam ao fechar.
- Movimento reduzido (`?movimento=reduzido` ou ajuste do sistema): sem varredura nem balanço, chegada em 0,3 s,
  mesmos enquadramentos; as animações de interface só esmaecem.

## Outras correções desta fase

- Modo lista com o fluxo completo: ranking, forma de venda, bairro, parceiros, proposta, aceite, prévia e tabela de clientes.
- Botão **Ver em lista** na vista do mapa.
- Barra da cidade cortava “Ver globo” em 360 px.
- Link “Ver em lista” aparecia em azul padrão, ilegível.
- Rodapé de 13 produtos agora esmaece na borda para indicar que rola.
- Sem o servidor de mapas, o app não ficava pronto e a cena não começava. Agora segue com contornos, bairros
  e parceiros locais e mostra um aviso.

## Pendências e riscos

1. ~~Creatina Gummy em 6º no rodapé de Porto Alegre.~~ Resolvido: os três produtos da cena (Body Splash, Gloss e
   Creatina Gummy) ficam sempre primeiro no rodapé. O ranking completo, na gaveta e no modo lista, mantém a ordem real.
2. **Mapa sem internet**: a cena funciona, mas o globo fica sem continentes e ruas. Para ficar 100% offline, falta
   um recorte local de mapa (PMTiles de Porto Alegre + mundo em baixa resolução, alguns MB).
3. Leitor de tela real (NVDA) não foi usado; conferi rótulos, papéis ARIA e ordem de foco.
4. O pacote principal tem 2,1 MB (612 kB comprimido). Para localhost é irrelevante; para publicação vale dividir.
