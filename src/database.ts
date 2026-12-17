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
    max: 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
  });

  return {
    async query(sql, parameters = []) {
      const result = await pool.query(sql, [...parameters]);
      return { rows: result.rows, rowCount: result.rowCount };
    },
    close: () => pool.end(),
  };
}