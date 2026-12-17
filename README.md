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

---

## 2. Como Executar o Ambiente

### Pré-requisitos
- Docker e Docker Compose instalados e em execução.
- Node.js (versão 20 ou superior).
- .NET 8 SDK para compilar e executar a aplicação de referência existente em `legado/`.

### Inicialização e Carga (Linux / macOS / WSL)

```bash
# 1. Gerar os dados sintéticos (caso deseje regenerar a massa de dados)
node scripts/gerar-dados.js

# 2. Subir o banco de dados e carregar os dados
PGR_DB_PORT=55432 ./scripts/carga.sh

# 3. Compilar e iniciar a aplicação de referência .NET 8 (porta padrão: 3300)
dotnet build legado/Legado.csproj
PORT=3300 dotnet run --project legado
```

### Inicialização e Carga (Windows PowerShell)

```powershell
# 1. Gerar os dados sintéticos
node .\scripts\gerar-dados.js

# 2. Configurar a porta e executar a carga
$env:PGR_DB_PORT = "55432"
.\scripts\carga.ps1

# 3. Compilar e iniciar a aplicação de referência .NET 8
$env:PORT = "3300"
dotnet build .\legado\Legado.csproj
dotnet run --project .\legado
```

### Nova API TypeScript

A nova API roda na porta `3400`, para poder coexistir com a API legada na porta `3300`. Os valores do `.env.example` correspondem ao PostgreSQL definido no `docker-compose.yml`; para o healthcheck, basta que o serviço esteja ativo.

```bash
cp .env.example .env
npm install
npm run build
npm test
npm run dev
```

No Windows PowerShell, use `Copy-Item .env.example .env` no lugar de `cp`. Para executar a versao compilada, rode `npm start` depois do build. Verifique a conexao com o banco em `http://localhost:3400/health`.

As rotas `GET /api/piaps` e `GET /api/escalonamentos` preservam os contratos da referência e executam uma consulta SQL por requisição. PIAPs aceitam `status` e `top3` (true/1/sim ou false/0/nao); escalonamentos aceitam `nivelOrigem` e `nivelDestino` (N1 a N5). Os resultados são ordenados por ID e limitados a 12 e 15 itens, respectivamente. Comentários de PIAP são limitados aos cinco mais recentes; vínculos anteriores são resolvidos pelo ID, mesmo quando não aparecem na página filtrada.

O dashboard `GET /api/dashboard/:plantaId` retorna snapshots recentes e medições com realizado, acumulado, override, meta e semáforo. O parâmetro `dias` limita a quantidade de snapshots entre 1 e 30; valores inválidos usam 10. As medições são limitadas a oito por snapshot. Metas específicas do período têm prioridade sobre a meta padrão; o override numérico substitui o realizado apenas no cálculo do valor efetivo e do semáforo. Para OEE, valores maiores são melhores; para os demais, menores são melhores. As regras do dashboard são funções isoladas do banco. A consulta é parametrizada e executada em uma chamada SQL; medições e metas empatadas são escolhidas pelo menor ID para tornar determinística uma seleção sem ordenação explícita no legado.

Para executar também os testes de integração PostgreSQL, informe uma base de testes descartável em `TEST_DATABASE_URL` ao executar `npm test`. Os testes usam tabelas temporárias em transações e não alteram as tabelas permanentes. A comparação exploratória de desempenho está em `docs/baseline.md`.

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
