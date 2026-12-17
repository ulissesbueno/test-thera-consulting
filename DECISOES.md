# Decisões da solução

## Escopo e execução

A entrega é uma API de leitura em Node.js 20+ e TypeScript, com Fastify, PostgreSQL 16, `pg` e Zod. A referência .NET 8 permanece disponível para comparação; não é necessária para executar a nova API. O foco é backend: não há interface gráfica nem implementação de comandos de escrita.

Para configurar o banco, instalar dependências, iniciar a API e executar os testes, siga o [README](README.md). Os fluxos e regras de negócio estão em [docs/use-cases.md](docs/use-cases.md), e os dados e método das medições em [docs/baseline.md](docs/baseline.md).

## Arquitetura

- **Apresentação:** rotas Fastify validam e normalizam parâmetros, traduzem erros de entrada e retornam os contratos HTTP. Falhas inesperadas são registradas, sem expor detalhes internos; `/health` verifica a conexão com o banco.
- **Aplicação:** os casos de uso coordenam as consultas através de interfaces de repositório, montam a resposta e registram duração e número de chamadas SQL.
- **Domínio:** os tipos representam reuniões, dashboard e ocorrências. As regras de cálculo do dashboard são funções independentes do banco, testáveis isoladamente.
- **Infraestrutura:** repositórios PostgreSQL implementam as portas com SQL parametrizado. A composição em `src/app.ts` injeta o banco; `src/server.ts` carrega configuração, inicia e encerra o serviço e o pool.

Esta separação permite testar regras e rotas com dependências simuladas e executar testes de integração sobre PostgreSQL real. O custo é manter interfaces e mapeamentos adicionais; as consultas e parte da montagem do JSON continuam específicas do PostgreSQL, portanto trocar de banco exigiria novos repositórios.

## Compatibilidade e regras

A API preserva os formatos, filtros e limites observados nas rotas de negócio da referência. São mantidos comportamentos como turno desconhecido ignorado e `dias` inválido usando 10 snapshots. Erros de validação e de recursos inexistentes dessas rotas usam `erro`; erros inesperados e rotas desconhecidas usam o envelope geral `error` da aplicação. Os tempos são observacionais e variam entre requisições.

No dashboard, a meta do período prevalece sobre a padrão quando é numérica. Um override numérico substitui o realizado no cálculo do valor efetivo e do semáforo; OEE é melhor quanto maior, os demais indicadores quanto menores. Ao contrário do legado, que não ordena explicitamente medições e metas antes do `LIMIT`, a nova consulta desempata pelo menor ID. Isso dá estabilidade, mas pode selecionar registros diferentes em bases com outra ordem física.

## Estratégia de otimização

1. Reduzir os acessos repetidos por item: cada rota de negócio executa uma chamada SQL parametrizada por requisição. A consulta seleciona os registros relevantes e agrega relacionamentos e JSON no PostgreSQL; uma chamada não significa necessariamente uma única operação interna no plano.
2. Preservar os limites de resposta existentes: até 12 reuniões ou PIAPs, 15 escalonamentos, 30 snapshots e oito medições por snapshot. `total` é o tamanho da lista retornada, não uma contagem global. Não foi introduzida paginação incompatível com o contrato.
3. Criar os oito índices de [sql/performance-indexes.sql](sql/performance-indexes.sql), orientados por planos de execução: snapshots, medições e metas por planta/período; medições, planos e PIAPs por reunião; escalonamentos por PIAP; e comentários por entidade. A carga atualiza as estatísticas com `ANALYZE`.
4. Reutilizar conexões por meio de um pool limitado e configurar timeouts de conexão, ociosidade e execução SQL. A configuração e os cuidados para aplicar índices em uma base existente estão no [README](README.md#desempenho-e-limites-operacionais).

O SQL com agregações reduz round-trips, mas é mais complexo, transfere trabalho ao banco e precisa de validação de planos e dados reais. Índices ocupam espaço e aumentam o custo de escrita/manutenção; sua criação não concorrente pode bloquear escritas. O pool é por processo e deve ser dimensionado para o total de réplicas. O timeout de comando não limita toda a requisição. Algumas coleções aninhadas não têm limite geral; paginá-las exigiria mudar o contrato. Não foram adicionados cache ou índices para filtros sem evidência suficiente.

## Resultados observados

As comparações abaixo foram coletadas localmente em 2026-12-17, com a mesma base sintética já carregada e seed original desconhecida. São medianas de três requisições sequenciais por API, sem controle completo de cache ou carga do host:

- Reuniões: legado 1.448 ms e 61 chamadas SQL; TypeScript 14 ms e uma chamada. Os itens coincidiram nos filtros exercitados.
- Resumo da reunião 2: legado 766 ms e 31 chamadas; TypeScript 42 ms e uma chamada. O conteúdo coincidiu, excluindo tempo e contagem de consultas.
- Dashboard da planta 1: legado 2.917 ms e 96 chamadas; TypeScript 197 ms e uma chamada. O conteúdo coincidiu nos casos padrão e `dias=1`, excluindo tempo e contagem.

Separadamente, `npm run benchmark:sql` comparou as consultas da nova API em cópias temporárias consistentes, antes e depois dos índices, com uma execução de aquecimento e mediana de cinco planos por caso. O dashboard padrão passou de 260,329 para 20,564 ms; reuniões de 21,248 para 2,321 ms; e escalonamentos de 0,838 para 1,525 ms, sem ganho nesse último caso. O roteiro verifica igualdade estrita dos resultados SQL antes/depois; nessa massa, os oito índices temporários ocuparam aproximadamente 9 MiB.

Os números HTTP e SQL medem coisas diferentes e não devem ser comparados diretamente. As amostras são pequenas, locais e sem concorrência; não representam p95, throughput ou garantia de produção. O custo de escrita dos índices não foi medido. O roteiro SQL usa buffers temporários e depende de permissões e recursos locais. Para decidir capacidade ou desempenho em produção, repetir com dados representativos, concorrência, observabilidade e ambiente reais. O [baseline](docs/baseline.md) registra detalhes, outros casos e limitações.
