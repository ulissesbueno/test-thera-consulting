import { Pool } from "pg";
import type { AppConfig } from "./config.js";

export interface Database {
  query(sql: string, parameters?: readonly unknown[]): Promise<QueryResult>;
  close(): Promise<void>;
}

export type QueryResult = {
  rows: Record<string, unknown>[];
  rowCount: number | null;
};

export function createDatabase(config: AppConfig["database"]): Database {
  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.name,
    user: config.user,
    password: config.password,
    max: config.poolMax,
    connectionTimeoutMillis: config.connectTimeoutMs,
    idleTimeoutMillis: config.idleTimeoutMs,
    statement_timeout: config.statementTimeoutMs,
  });

  pool.on("error", (error) => {
    console.error("Idle database connection failed", error);
  });

  return {
    async query(sql, parameters = []) {
      const result = await pool.query(sql, [...parameters]);
      return { rows: result.rows, rowCount: result.rowCount };
    },
    close: () => pool.end(),
  };
}