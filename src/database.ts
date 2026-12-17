import { Pool } from "pg";
import type { AppConfig } from "./config.js";

export interface Database {
  query(sql: string): Promise<void>;
  close(): Promise<void>;
}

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
    async query(sql) {
      await pool.query(sql);
    },
    close: () => pool.end(),
  };
}