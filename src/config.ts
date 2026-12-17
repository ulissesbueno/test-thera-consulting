import { z } from "zod";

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
    },
  };
}