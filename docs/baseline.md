# Baseline da API legada

## Objetivo

Registrar contratos, validacoes e custo observado dos endpoints antes da nova implementacao em TypeScript. Esta baseline e uma referencia local, nao uma meta de producao.

## Ambiente e metodo

- Coleta em 2026-12-16, no Linux.
- API de referencia .NET 8 em `http://localhost:3300`.
- PostgreSQL 16 no Docker, banco `pgr_teste`, porta local `55432`.
- Foi usada a base que ja estava carregada. A carga nao foi executada durante esta coleta; a seed original nao foi confirmada.
- Chamadas GET sequenciais, sem concorrencia. Tres amostras por endpoint; a API ja estava ativa e havia recebido chamadas anteriores.
- `serverMs` e `sql` sao os campos `tempo_ms` e `consultas_sql` retornados pelo endpoint. `clientMs` e a duracao medida pelo cliente local com `fetch`.
- Os valores de latencia resumidos sao medianas das tres amostras. As amostras individuais ficam registradas abaixo para comparacao.

## Contratos observados

- `GET /health`: retorna status do servico e resultado da verificacao do PostgreSQL. Respondeu HTTP 200 com o banco conectado.
- `GET /api/reunioes`: resposta com `total`, `tempo_ms`, `consultas_sql` e `itens`.
- `GET /api/dashboard/{plantaId}`: resposta com `planta`, `tempo_ms`, `consultas_sql` e `snapshots`.
- `GET /api/piaps`: resposta com `total`, `tempo_ms`, `consultas_sql` e `itens`.
- `GET /api/escalonamentos`: resposta com `total`, `tempo_ms`, `consultas_sql` e `itens`.
- `GET /api/reunioes/{id}/resumo`: resposta com `tempo_ms`, `consultas_sql`, `reuniao`, `tempo_total_pilares_segundos`, `participantes`, `pilares`, `indicadores`, `planos_acao`, `piaps` e `comentarios`.

## Filtros e validacoes

- Reunioes: `plantaId` aceita digitos; `nivel` aceita `N1` a `N5` sem diferenciar maiusculas de minusculas; `turno` aceita `A`/`MANHA`, `B`/`TARDE` e `C`/`NOITE`. Um turno desconhecido e ignorado, nao gera erro.
- Dashboard: `dias` entre 1 e 30 altera o limite de snapshots. Valor fora da faixa ou nao numerico e ignorado, mantendo o padrao de 10 snapshots.
- PIAPS: `status` e normalizado para maiusculas e validado pelo formato de letras, digitos e `_`; `top3` aceita `true`, `1`, `sim`, `false`, `0` e `nao`. Um valor desconhecido de `top3` e ignorado.
- Escalonamentos: `nivelOrigem` e `nivelDestino` aceitam `N1` a `N5`, sem diferenciar maiusculas de minusculas.
- Resumo: o identificador da reuniao deve conter apenas digitos.
- Erros de validacao observados retornam JSON com a chave `erro`. Os casos exercitados estao na secao seguinte.

## Casos exercitados

- `GET /api/reunioes?plantaId=1&nivel=n1&turno=A`: HTTP 200.
- `GET /api/reunioes?turno=XYZ`: HTTP 200; o filtro de turno desconhecido foi ignorado.
- `GET /api/reunioes?plantaId=x`: HTTP 400, `plantaId inválido`.
- `GET /api/reunioes?nivel=N9`: HTTP 400, `nivel inválido`.
- `GET /api/dashboard/1?dias=99`: HTTP 200, retornou 10 snapshots (limite padrao).
- `GET /api/dashboard/abc`: HTTP 400, `ID de planta inválido`.
- `GET /api/dashboard/999999`: HTTP 404, `Planta não encontrada`.
- `GET /api/piaps?status=aberto&top3=true`: HTTP 200.
- `GET /api/piaps?status=aberto%3Bdrop`: HTTP 400, `Filtro de status inválido`.
- `GET /api/escalonamentos?nivelOrigem=N1&nivelDestino=N2`: HTTP 200.
- `GET /api/escalonamentos?nivelOrigem=N9`: HTTP 400, `nivelOrigem inválido`.
- `GET /api/reunioes/1/resumo`: HTTP 200.
- `GET /api/reunioes/abc/resumo`: HTTP 400, `ID de reunião inválido`.
- `GET /api/reunioes/999999/resumo`: HTTP 404, `Reunião não encontrada`.
- `GET /api/nao-existe`: HTTP 404, `Rota não encontrada`.

Os erros de banco de dados, falha de conexao e resposta HTTP 500 nao foram provocados nesta coleta.

## Medicoes

Latencias em milissegundos. Os numeros entre parenteses sao `serverMs / clientMs`; a contagem SQL e a mesma nas tres amostras de cada rota.

- `GET /api/reunioes`: mediana 1.539 / 1.545,2; 61 consultas SQL. Amostras: 1.546/1.705,3; 1.432/1.442,0; 1.539/1.545,2.
- `GET /api/dashboard/1`: mediana 2.585 / 2.597,0; 96 consultas SQL. Amostras: 2.585/2.597,0; 2.685/2.692,1; 2.148/2.150,6.
- `GET /api/piaps`: mediana 1.100 / 1.106,2; 45 consultas SQL. Amostras: 1.100/1.106,2; 1.086/1.092,6; 1.160/1.167,4.
- `GET /api/escalonamentos`: mediana 481 / 484,4; 20 consultas SQL. Amostras: 550/553,3; 481/484,4; 460/475,2.
- `GET /api/reunioes/1/resumo`: mediana 607 / 617,5; 28 consultas SQL. Amostras: 581/583,5; 607/617,5; 777/780,2.

## Interpretacao e limitacoes

O dashboard e a listagem de reunioes sao os maiores custos observados nesta coleta, tanto em consultas SQL quanto em latencia. A contagem de consultas e um sinal para investigar, nao prova por si so que cada consulta seja desnecessaria.

Esta coleta representa uma unica maquina, base local e tres requisicoes sequenciais por rota. Nao mede p95, throughput ou comportamento sob concorrencia. Latencias podem variar com carga do host, cache, estado do banco e aquecimento da aplicacao. Para comparacoes, recarregar a mesma massa com a mesma seed e repetir o mesmo roteiro; a carga existente limpa e recria os dados do banco.

## Comparacao da nova listagem

Em 2026-12-17, a nova rota TypeScript foi comparada com a API legada usando a mesma base que estava carregada. Os itens retornados foram iguais nos caminhos sem filtro, com `plantaId=1`, `nivel=n1`, `turno=manha`, com os tres filtros combinados e com `turno=XYZ` (comportamento legado: ignorar turno desconhecido). Todos responderam HTTP 200 e retornaram 12 itens.

Tres chamadas sequenciais por API para `GET /api/reunioes`, sem concorrencia:

- Legado: mediana de 1.448 ms no servidor e 1.452 ms no cliente; 61 consultas SQL por requisicao.
- TypeScript: mediana de 14 ms no servidor e 18 ms no cliente; 1 consulta SQL por requisicao.
- Amostras do servidor, legado: 2.041, 1.193 e 1.448 ms. TypeScript: 8, 18 e 14 ms.

A comparacao e exploratoria: foi feita localmente, com apenas tres amostras e sem controle de cache ou carga do host. A seed exata da base continua desconhecida. Os tempos nao devem ser tratados como benchmark de producao; a contagem SQL e confirmada pela medicao da requisicao e pelo teste que verifica uma unica chamada ao banco.

## Comparacao do resumo de reuniao

Em 2026-12-17, `GET /api/reunioes/2/resumo` foi comparado entre a API legada e a TypeScript na mesma base local. O conteudo completo foi igual apos desconsiderar apenas `tempo_ms` e `consultas_sql`. A reuniao usada continha participantes, pilares, indicadores, plano de acao, PIAP, escalonamento e comentarios.

Tres chamadas sequenciais por API, sem concorrencia:

- Legado: mediana de 766 ms e 31 consultas SQL por requisicao. Amostras: 757, 1.040 e 766 ms.
- TypeScript: mediana de 42 ms e 1 consulta SQL por requisicao. Amostras: 42, 64 e 42 ms.

Esta comparacao tem as mesmas limitacoes da secao anterior: ambiente local, tres amostras e sem controle de cache ou carga do host. Os tempos sao exploratorios; a equivalencia do contrato e a reducao de round-trips sao os resultados principais.

## Comparacao do dashboard

Em 2026-12-17, as duas APIs foram comparadas com a mesma base local ja carregada, sem recarga ou seed confirmada. Foram feitas tres chamadas sequenciais por API, alternando legado e TypeScript, sem concorrencia. Para `GET /api/dashboard/1`, o conteudo completo foi igual apos excluir `tempo_ms` e `consultas_sql`; a mesma verificacao foi feita para `?dias=1`.

- Legado, rota padrao: servidor 2.455, 2.987 e 2.917 ms (mediana 2.917 ms); cliente 2.461,7, 2.994,1 e 2.922,9 ms (mediana 2.922,9 ms); 96 consultas SQL.
- TypeScript, rota padrao: servidor 170, 228 e 197 ms (mediana 197 ms); cliente 176,1, 235 e 202,8 ms (mediana 202,8 ms); 1 consulta SQL.
- Baseline anterior da rota padrao: mediana 2.585 ms no servidor e 96 consultas; foi coletada em outro momento, portanto nao controla mudancas de carga ou cache.
- Com `?dias=1`, o legado mediu 388, 331 e 536 ms no servidor e 13 consultas; a nova API mediu 297, 55 e 64 ms e uma consulta. A primeira amostra de cliente do legado (8.063,3 ms) inclui atraso de conexao/aquecimento e nao representa somente o processamento do servidor.

O legado nao ordena explicitamente as medicoes e metas ao aplicar `LIMIT`. A nova consulta usa o menor ID para desempatar; a equivalencia observada nao garante a mesma selecao em bases cujo plano ou ordem fisica seja diferente. A comparacao tem carater exploratorio, com apenas tres amostras, sem controle de cache ou carga do host; nao mede concorrencia, p95 ou throughput.