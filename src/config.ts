import { z } from "zod";

const numericSetting = (minimum: number, maximum: number, defaultValue: number) =>
  z.preprocess(
    (value) => typeof value === "string" && value.trim() === "" ? NaN : value,
    z.coerce.number().int().min(minimum).max(maximum).default(defaultValue),
  );

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().min(1).default("0.0.0.0"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3400),
    PGR_DB_HOST: z.string().min(1).default("localhost"),
    PGR_DB_PORT: z.coerce.number().int().min(1).max(65535).default(55432),
    PGR_DB_NAME: z.string().min(1).default("pgr_teste"),
    PGR_DB_USER: z.string().min(1).default("pgr_dev"),
    PGR_DB_PASSWORD: z.string().min(1).default("pgr_dev_password"),
    PGR_DB_POOL_MAX: numericSetting(1, 100, 10),
    PGR_DB_CONNECT_TIMEOUT_MS: numericSetting(1, 600000, 3000),
    PGR_DB_IDLE_TIMEOUT_MS: numericSetting(1, 600000, 30000),
    PGR_DB_STATEMENT_TIMEOUT_MS: numericSetting(0, 600000, 15000),
  })
  .superRefine((config, context) => {
    if (config.NODE_ENV === "production" && config.PGR_DB_PASSWORD === "pgr_dev_password") {
      context.addIssue({
        code: "custom",
        path: ["PGR_DB_PASSWORD"],
        message: "must be overridden in production",
      });
    }
  });

export type AppConfig = {
  nodeEnv: "development" | "test" | "production";
  host: string;
  port: number;
  database: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    poolMax: number;
    connectTimeoutMs: number;
    idleTimeoutMs: number;
    statementTimeoutMs: number;
  };
};

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = environmentSchema.safeParse(environment);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    host: parsed.data.HOST,
    port: parsed.data.PORT,
    database: {
      host: parsed.data.PGR_DB_HOST,
      port: parsed.data.PGR_DB_PORT,
      name: parsed.data.PGR_DB_NAME,
      user: parsed.data.PGR_DB_USER,
      password: parsed.data.PGR_DB_PASSWORD,
      poolMax: parsed.data.PGR_DB_POOL_MAX,
      connectTimeoutMs: parsed.data.PGR_DB_CONNECT_TIMEOUT_MS,
      idleTimeoutMs: parsed.data.PGR_DB_IDLE_TIMEOUT_MS,
      statementTimeoutMs: parsed.data.PGR_DB_STATEMENT_TIMEOUT_MS,
    },
  };
}