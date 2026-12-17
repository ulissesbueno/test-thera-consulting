import "dotenv/config";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDatabase } from "./database.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const database = createDatabase(config.database);
  const app = createApp({ database });

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    app.log.error({ err: error }, "Application startup failed");
    await app.close();
    process.exitCode = 1;
    return;
  }

  const shutdown = (): void => {
    void app.close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((error: unknown) => {
  console.error("Application configuration failed", error);
  process.exitCode = 1;
});