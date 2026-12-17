# Caso Técnico — Sistema de Rotinas Industriais (CR Digital)

Este repositório contém o ambiente e a especificação para o desafio técnico de modernização do CR Digital, módulo de gestão de rotinas e excelência operacional industrial.

O sistema simula rituais de governança operacional de plantas industriais, cobrindo reuniões N1–N5, controle de presença, cronometragem por pilares operacionais, monitoramento de quatro indicadores industriais (Delay, Speed Loss, Waste e OEE), apontamento de anomalias (PIAPS), escalonamento hierárquico rastreável e acompanhamento de planos de ação.

> **Importante:** Todos os dados contidos neste repositório são fictícios e gerados sinteticamente para fins de avaliação técnica, não representando informações nem código proprietário.

---

## 1. Conteúdo do Repositório

- `docker-compose.yml`: Orquestração do banco de dados relacional PostgreSQL 16 no serviço `pgr-postgres`, com banco `pgr_teste`, usuário `pgr_dev`, senha `pgr_dev_password` e porta mapeada via `PGR_DB_PORT` (padrão: `55432`).
- `sql/schema.sql`: Definição estrutural das tabelas e relacionamentos do banco de dados inicial.
- `sql/dados/`: Massa de dados sintéticos em formato CSV com volume expressivo para teste de carga.
- `scripts/gerar-dados.js`: Gerador autônomo de dados mock em Node.js (sem dependências externas), com suporte a semente determinística (ex.: `SEED=20261130 node scripts/gerar-dados.js`).
- `scripts/carga.sh`: Script automatizado para Linux/macOS que inicializa o container, aguarda prontidão do banco, aplica o esquema e executa a carga de dados.
- `scripts/carga.ps1`: Script equivalente para Windows PowerShell com as mesmas etapas automatizadas de carga.
- `legado/`: Implementação de referência funcional existente, executando na porta `3300`, útil para inspecionar os contratos de dados e o comportamento esperado.
- `docs/use-cases.md`: Especificação aprofundada dos casos de uso, regras de negócio e jornadas operacionais do CR Digital.
- `DECISOES.md`: Arquitetura, otimizações, trade-offs e resultados da nova API.
- `docs/baseline.md`: Método e medições exploratórias da referência e da nova solução.

---

## 2. Como Executar o Ambiente

### Pré-requisitos
- Docker com Docker Compose e daemon em execução.
- Node.js 20 ou superior e npm.
- `curl` para as verificações HTTP. .NET 8 SDK é necessário **somente** para executar a referência em `legado/`.

Execute os comandos na raiz do repositório. As portas locais `55432` (PostgreSQL) e `3400` (API) devem estar disponíveis. Os dados e credenciais padrão são exclusivamente para desenvolvimento local.

**Atenção:** os scripts de carga regeneram e sobrescrevem os CSVs em `sql/dados/` e executam `TRUNCATE ... CASCADE` nas tabelas do banco, apagando os dados anteriores. Não os execute em uma base que precise preservar.

### Inicialização (Linux / macOS / WSL)

```bash
# Copie apenas se ainda não existir um .env que deseja preservar.
cp .env.example .env
npm ci

# Gera os CSVs com seed fixa, sobe o banco, aplica schema e índices e carrega os dados.
SEED=20261130 PGR_DB_PORT=55432 ./scripts/carga.sh

npm run build
npm start
```

Mantenha a API em execução e use outro terminal para as verificações abaixo. Para desenvolvimento com reinício automático, use `npm run dev` no lugar de `npm start`.

### Inicialização (Windows PowerShell)

```powershell
Copy-Item .env.example .env # apenas se ainda não houver .env a preservar
npm ci
$env:SEED = "20261130"
$env:PGR_DB_PORT = "55432"
.\scripts\carga.ps1
npm run build
npm start
```

A carga usa a seed `20261130` por padrão; defina `SEED` antes da execução para outra massa. Mesmo com seed fixa, use a mesma versão do código e do ambiente para comparações. O volume Docker persiste após `docker compose stop`; uma nova carga substitui os dados.

As configurações da API são lidas de `.env` ou de variáveis de ambiente; estas últimas têm precedência. Os valores de `.env.example` correspondem ao Compose. Se mudar a porta do banco, ajuste `PGR_DB_PORT` no `.env` **e** na variável de ambiente usada para iniciar a carga/Compose. Em produção, configure credenciais próprias: a senha padrão é rejeitada pela API em `NODE_ENV=production`.

### Verificação da API

Em outro terminal, após a carga e com a API em execução:

```bash
curl -fsS http://localhost:3400/health
curl -fsS 'http://localhost:3400/api/reunioes?plantaId=1&nivel=N1'
curl -fsS 'http://localhost:3400/api/dashboard/1?dias=10'
curl -fsS 'http://localhost:3400/api/piaps?status=ABERTO&top3=true'
curl -fsS 'http://localhost:3400/api/escalonamentos?nivelOrigem=N1'
curl -fsS http://localhost:3400/api/reunioes/1/resumo
curl -i 'http://localhost:3400/api/reunioes?plantaId=x'
```

No PowerShell, substitua `curl` por `curl.exe`. O healthcheck deve responder HTTP 200 com `status` e `database` iguais a `ok`; ele verifica a conexão, não a presença da massa. As cinco consultas devem responder HTTP 200 com JSON; as respostas incluem `consultas_sql: 1`. A última chamada deve responder HTTP 400 com `erro: "plantaId inválido"`. Se o banco estiver indisponível, `/health` responde 503. Se a porta estiver ocupada, ajuste `PORT` no `.env` e nos exemplos.

### Testes automatizados

Após `npm ci`, execute `npm run typecheck` e `npm test`. Sem `TEST_DATABASE_URL`, os testes que dependem de PostgreSQL são marcados como `SKIP`; os demais cobrem regras, rotas, configuração e erros usando dependências simuladas.

Para executar também os testes de integração, com o Compose ativo, crie uma base local **descartável** uma única vez e forneça sua URL ao runner:

```bash
docker compose exec -T pgr-postgres createdb -U pgr_dev pgr_testes
TEST_DATABASE_URL='postgresql://pgr_dev:pgr_dev_password@localhost:55432/pgr_testes' npm test
```

No PowerShell:

```powershell
docker compose exec -T pgr-postgres createdb -U pgr_dev pgr_testes
$env:TEST_DATABASE_URL = 'postgresql://pgr_dev:pgr_dev_password@localhost:55432/pgr_testes'
npm test
Remove-Item Env:TEST_DATABASE_URL
```

Se `pgr_testes` já existir, reutilize-a apenas se for descartável e omita o `createdb`; não apague uma base existente. Ajuste host, porta e credenciais da URL conforme a configuração. Os testes de repositório usam tabelas temporárias, os de pool executam consultas e verificam timeout; a base precisa permitir conexão e criação de tabelas temporárias. O resumo do runner deve indicar zero falhas e nenhum `SKIP` por ausência de `TEST_DATABASE_URL`.

### Referência legada (opcional)

A API TypeScript usa a porta `3400` e pode coexistir com a referência .NET na porta `3300`:

```bash
dotnet build legado/Legado.csproj
dotnet run --project legado
```

Consulte [legado/README.md](legado/README.md) para detalhes. Para encerrar, use `Ctrl+C` nas APIs e `docker compose stop` para parar o banco sem remover o volume.

As rotas `GET /api/piaps` e `GET /api/escalonamentos` preservam os contratos da referência e executam uma consulta SQL por requisição. PIAPs aceitam `status` e `top3` (true/1/sim ou false/0/nao); escalonamentos aceitam `nivelOrigem` e `nivelDestino` (N1 a N5). Os resultados são ordenados por ID e limitados a 12 e 15 itens, respectivamente. Comentários de PIAP são limitados aos cinco mais recentes; vínculos anteriores são resolvidos pelo ID, mesmo quando não aparecem na página filtrada.

O dashboard `GET /api/dashboard/:plantaId` retorna snapshots recentes e medições com realizado, acumulado, override, meta e semáforo. O parâmetro `dias` limita a quantidade de snapshots entre 1 e 30; valores inválidos usam 10. As medições são limitadas a oito por snapshot. Metas específicas do período têm prioridade sobre a meta padrão; o override numérico substitui o realizado apenas no cálculo do valor efetivo e do semáforo. Para OEE, valores maiores são melhores; para os demais, menores são melhores. As regras do dashboard são funções isoladas do banco. A consulta é parametrizada e executada em uma chamada SQL; medições e metas empatadas são escolhidas pelo menor ID para tornar determinística uma seleção sem ordenação explícita no legado.

### Desempenho e limites operacionais

Os scripts de carga aplicam `sql/performance-indexes.sql` após carregar os dados e atualizam as estatísticas. Para uma base existente, aplique os índices explicitamente, sem executar os scripts de carga (que apagam e recriam os dados):

```bash
docker compose exec -T pgr-postgres psql -v ON_ERROR_STOP=1 -U pgr_dev -d pgr_teste < sql/performance-indexes.sql
docker compose exec -T pgr-postgres psql -v ON_ERROR_STOP=1 -U pgr_dev -d pgr_teste -c 'ANALYZE dashboard_snapshot, indicador_valor, meta_indicador, plano_acao, piap, escalonamento, comentario;'
```

O arquivo pode ser executado novamente (`IF NOT EXISTS`), mas não valida a definição de um índice preexistente com o mesmo nome. A criação é não concorrente e pode bloquear escritas: em produção, planeje uma janela ou uma migração com `CREATE INDEX CONCURRENTLY` fora de transação, e verifique índices inválidos após falhas. Os índices aumentam o armazenamento e o custo de escrita.

O pool é por processo: `PGR_DB_POOL_MAX` (padrão 10, máximo 100), `PGR_DB_CONNECT_TIMEOUT_MS` (3000 ms, tanto para conexão como espera por uma vaga) e `PGR_DB_IDLE_TIMEOUT_MS` (30000 ms). `PGR_DB_STATEMENT_TIMEOUT_MS` limita cada comando no PostgreSQL (padrão 15000 ms, `0` desabilita); cancelamentos são registrados e seguem o envelope de erro 500 existente, enquanto `/health` retorna 503 quando a verificação falha. Os demais limites aceitam valores positivos de até 600000 ms. Dimensione o pool considerando todas as réplicas e o limite de conexões do PostgreSQL. O timeout de comando não limita o tempo total da requisição ou a transmissão da resposta.

Não foi adicionada paginação: reuniões e PIAPs continuam retornando os primeiros 12 itens, escalonamentos os primeiros 15, e `total` continua sendo o tamanho da lista, não uma contagem global. O dashboard continua limitado a 30 snapshots e oito medições por snapshot. Coleções aninhadas do resumo e escalonamentos por PIAP não têm limite geral; limitar ou paginar esses dados exigiria uma alteração explícita de contrato.

`npm run benchmark:sql` compara os planos e resultados antes/depois em cópias temporárias consistentes das tabelas da base configurada; exige permissão para ler as tabelas e criar tabelas temporárias, e consome recursos locais. Não altera índices ou dados permanentes. Veja método, resultados e limitações em `docs/baseline.md`.

---

## 3. Contratos da API de Referência

A aplicação disponibiliza os seguintes endpoints de consulta na porta configurada (padrão `3300`):

- `GET /health` — Verificação de integridade operacional do serviço e conexão com o banco.
- `GET /api/reunioes` — Listagem de reuniões cadastradas (suporta filtros opcionais `?plantaId=<id>` e `?nivel=<N1..N5>`), com resumo de presença, PIAPS e planos em aberto.
- `GET /api/dashboard/:plantaId` — Painel com snapshots e detalhamento dos 4 KPIs da planta (Delay, Speed Loss, Waste, OEE), incluindo metas, overrides, acumulados e semáforo.
- `GET /api/piaps` — Listagem de anomalias operacionais (PIAPS) com autor, cadeia de escalonamento e comentários.
- `GET /api/escalonamentos` — Listagem da trilha de escalonamentos N1→N5 com vínculo ao registro anterior (`campo_escalonado_id`) e resumo do PIAP.
- `GET /api/reunioes/:id/resumo` — Síntese completa de uma reunião (dados cadastrais, lista de presença, pilares com cronômetro, indicadores, planos de ação, anomalias e comentários).

Exemplo de verificação rápida:

```bash
curl http://localhost:3300/health
curl http://localhost:3300/api/reunioes
curl http://localhost:3300/api/dashboard/1
curl http://localhost:3300/api/piaps
curl http://localhost:3300/api/escalonamentos
curl http://localhost:3300/api/reunioes/1/resumo
```

Consulte o documento `docs/use-cases.md` para a descrição detalhada das regras e fluxos de cada funcionalidade.

---

## 4. O Desafio Técnico

A implementação atual na pasta `legado/` foi construída de forma direta e sem otimizações, apresentando consultas ineficientes ao banco, alta complexidade e lentidão no processamento.

Sua missão é desenvolver uma nova solução de backend que substitua a aplicação de referência, atendendo aos seguintes requisitos:

1. **Stack Tecnológica:**
   - Escolha livre entre **.NET 10 LTS (C#)** ou **Node.js (TypeScript)** para o backend. A aplicação de referência existente em `legado/` usa .NET 8; caso escolha C#, a nova solução deve mirar .NET 10 LTS.
2. **Escopo de Interface (Frontend):**
   - Opcional para candidatos com foco exclusivo em backend.
   - Obrigatório para candidatos com foco em fullstack ou frontend (construir interface que consuma os endpoints ou simule as interações do CR Digital).
3. **Eficiência e Performance:**
   - Estruturar consultas ao banco de dados e agregações de forma rápida e escalável, mitigando tempos de resposta elevados e sobrecarga no PostgreSQL.
4. **Testes Automatizados:**
   - Suíte de testes unitários cobrindo as regras de negócio centrais e tratamento de erros é obrigatória. Testes de integração são recomendados.
5. **Documentação de Decisões:**
   - Inclua um arquivo `DECISOES.md` (ou seção dedicada no README da sua solução) explicando as escolhas técnicas, estratégias de otimização adotadas e trade-offs avaliados.
6. **Critérios de Entrega:**
   - Forneça instruções claras e reproduzíveis para compilação, execução da aplicação e execução dos testes automatizados.
