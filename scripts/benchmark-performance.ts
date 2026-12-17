import "dotenv/config";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { loadConfig } from "../src/config.js";
import { GET_DASHBOARD_SQL } from "../src/infrastructure/postgres/postgres-dashboard-repository.js";
import { LIST_MEETINGS_SQL } from "../src/infrastructure/postgres/postgres-meeting-repository.js";
import { GET_MEETING_SUMMARY_SQL } from "../src/infrastructure/postgres/postgres-meeting-summary-repository.js";
import { LIST_ESCALATIONS_SQL, LIST_PIAPS_SQL } from "../src/infrastructure/postgres/postgres-occurrence-repository.js";

const tables = [
  "planta", "pessoa", "pilar", "indicador", "reuniao", "reuniao_usuario",
  "reuniao_pilar", "indicador_valor", "meta_indicador", "dashboard_snapshot",
  "plano_acao", "piap", "escalonamento", "comentario",
];
const cases: { name: string; sql: string; params: (string | number | boolean | null)[] }[] = [
  { name: "dashboard/1", sql: GET_DASHBOARD_SQL, params: [1, 10] },
  { name: "dashboard/1?dias=30", sql: GET_DASHBOARD_SQL, params: [1, 30] },
  { name: "reunioes", sql: LIST_MEETINGS_SQL, params: [null, null, null, 12] },
  { name: "reunioes filtradas", sql: LIST_MEETINGS_SQL, params: [1, "N1", "A", 12] },
  { name: "reunioes/2/resumo", sql: GET_MEETING_SUMMARY_SQL, params: ["2"] },
  { name: "piaps", sql: LIST_PIAPS_SQL, params: [null, null, 12] },
  { name: "piaps filtrados", sql: LIST_PIAPS_SQL, params: ["ABERTO", true, 12] },
  { name: "escalonamentos", sql: LIST_ESCALATIONS_SQL, params: [null, null, 15] },
  { name: "escalonamentos filtrados", sql: LIST_ESCALATIONS_SQL, params: ["N1", "N2", 15] },
];

type PlanNode = {
  "Node Type": string;
  "Relation Name"?: string;
  "Index Name"?: string;
  "Actual Loops": number;
  "Actual Rows": number;
  "Rows Removed by Filter"?: number;
  "Local Hit Blocks"?: number;
  "Local Read Blocks"?: number;
  Plans?: PlanNode[];
};
type Plan = { "Execution Time": number; Plan: PlanNode };

function scanDetails(node: PlanNode): string[] {
  const detail = node["Relation Name"]
    ? [`${node["Node Type"]} ${node["Relation Name"]}${node["Index Name"] ? ` (${node["Index Name"]})` : ""}: loops=${node["Actual Loops"]}, rows=${node["Actual Rows"]}, filtered=${node["Rows Removed by Filter"] ?? 0}`]
    : [];
  return detail.concat((node.Plans ?? []).flatMap(scanDetails));
}

async function main(): Promise<void> {
  const config = loadConfig().database;
  const client = new pg.Client({
    host: config.host, port: config.port, database: config.name,
    user: config.user, password: config.password,
  });
  await client.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    for (const table of tables) {
      await client.query(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING INDEXES) ON COMMIT DROP`);
      await client.query(`INSERT INTO ${table} SELECT * FROM public.${table}`);
    }
    const secondaryIndexes = await client.query<{ name: string }>(`
      SELECT quote_ident(n.nspname) || '.' || quote_ident(i.relname) AS name
      FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid
      JOIN pg_class t ON t.oid = x.indrelid JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.oid = pg_my_temp_schema()
        AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = x.indexrelid)
    `);
    for (const index of secondaryIndexes.rows) await client.query(`DROP INDEX ${index.name}`);
    for (const table of tables) await client.query(`ANALYZE ${table}`);

    const expected = new Map<string, unknown>();
    async function measure(phase: string): Promise<void> {
      for (const item of cases) {
        const result = await client.query(item.sql, item.params);
        if (phase === "before") expected.set(item.name, result.rows);
        else assert.deepStrictEqual(result.rows, expected.get(item.name), `Resultado alterado: ${item.name}`);
        const plans: Plan[] = [];
        for (let i = 0; i < 5; i++) {
          const explain = await client.query<{ "QUERY PLAN": Plan[] }>(
            `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${item.sql}`, item.params,
          );
          const plan = explain.rows[0]?.["QUERY PLAN"][0];
          if (!plan) throw new Error(`EXPLAIN sem resultado: ${item.name}`);
          plans.push(plan);
        }
        plans.sort((a, b) => a["Execution Time"] - b["Execution Time"]);
        const median = plans[2];
        if (!median) throw new Error(`Amostras insuficientes: ${item.name}`);
        console.log(`\n${phase} ${item.name}: ${median["Execution Time"]} ms (mediana de 5), local hit=${median.Plan["Local Hit Blocks"] ?? 0}, read=${median.Plan["Local Read Blocks"] ?? 0}`);
        console.log(scanDetails(median.Plan).join("\n"));
      }
    }
    await measure("before");
    const indexes = await readFile(new URL("../sql/performance-indexes.sql", import.meta.url), "utf8");
    await client.query(indexes);
    await client.query(indexes);
    for (const table of tables) await client.query(`ANALYZE ${table}`);
    const sizes = await client.query<{ name: string; bytes: string }>(`
      SELECT i.relname AS name, pg_relation_size(i.oid)::text AS bytes
      FROM pg_class i JOIN pg_namespace n ON n.oid = i.relnamespace
      WHERE n.oid = pg_my_temp_schema() AND i.relname LIKE 'idx_%'
      ORDER BY i.relname
    `);
    console.log("\nTamanho dos índices temporários:", sizes.rows);
    await measure("after");
    console.log("\nResultados SQL equivalentes para todos os casos.");
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
