import Fastify from "fastify";
import { GetDashboard } from "./application/use-cases/get-dashboard.js";
import { GetMeetingSummary } from "./application/use-cases/get-meeting-summary.js";
import { ListMeetings } from "./application/use-cases/list-meetings.js";
import { ListOccurrences } from "./application/use-cases/list-occurrences.js";
import type { Database } from "./database.js";
import { PostgresDashboardRepository } from "./infrastructure/postgres/postgres-dashboard-repository.js";
import { PostgresMeetingRepository } from "./infrastructure/postgres/postgres-meeting-repository.js";
import { PostgresMeetingSummaryRepository } from "./infrastructure/postgres/postgres-meeting-summary-repository.js";
import { PostgresOccurrenceRepository } from "./infrastructure/postgres/postgres-occurrence-repository.js";
import { registerMeetingRoutes } from "./presentation/http/meeting-routes.js";
import { registerDashboardRoutes } from "./presentation/http/dashboard-routes.js";
import { registerMeetingSummaryRoutes } from "./presentation/http/meeting-summary-routes.js";
import { registerOccurrenceRoutes } from "./presentation/http/occurrence-routes.js";

type AppOptions = {
  database: Database;
  logger?: boolean;
};

export function createApp({ database, logger = true }: AppOptions) {
  const app = Fastify({ logger });

  app.addHook("onClose", async () => {
    await database.close();
  });

  app.register(registerMeetingRoutes, {
    listMeetings: new ListMeetings(new PostgresMeetingRepository(database)),
  });
  app.register(registerDashboardRoutes, {
    getDashboard: new GetDashboard(new PostgresDashboardRepository(database)),
  });
  app.register(registerMeetingSummaryRoutes, {
    getMeetingSummary: new GetMeetingSummary(new PostgresMeetingSummaryRepository(database)),
  });
  app.register(registerOccurrenceRoutes, {
    listOccurrences: new ListOccurrences(new PostgresOccurrenceRepository(database)),
  });

  app.get("/health", async (request, reply) => {
    try {
      await database.query("SELECT 1");
      return reply.code(200).send({
        status: "ok",
        service: "pgr-cr-digital-api",
        database: "ok",
      });
    } catch (error) {
      request.log.error({ err: error }, "Database health check failed");
      return reply.code(503).send({
        error: {
          code: "DEPENDENCY_UNAVAILABLE",
          message: "Database unavailable",
          requestId: request.id,
        },
      });
    }
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: request.id,
      },
    }),
  );

  app.setErrorHandler((error, request, reply) => {
    const candidateStatusCode =
      error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
    const statusCode =
      typeof candidateStatusCode === "number" &&
      candidateStatusCode >= 400 &&
      candidateStatusCode < 500
        ? candidateStatusCode
        : 500;
    const code =
      statusCode === 400
        ? "BAD_REQUEST"
        : statusCode === 404
          ? "NOT_FOUND"
          : statusCode < 500
            ? "REQUEST_ERROR"
            : "INTERNAL_SERVER_ERROR";
    const message =
      statusCode < 500 && error instanceof Error ? error.message : "Internal server error";

    if (statusCode >= 500) {
      request.log.error({ err: error }, "Unhandled request error");
    }

    return reply.code(statusCode).send({
      error: {
        code,
        message,
        requestId: request.id,
      },
    });
  });

  return app;
}