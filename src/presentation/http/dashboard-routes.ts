import type { FastifyPluginAsync } from "fastify";
import type { GetDashboard } from "../../application/use-cases/get-dashboard.js";

type DashboardRoutesOptions = { getDashboard: GetDashboard };

export const registerDashboardRoutes: FastifyPluginAsync<DashboardRoutesOptions> = async (
  app, { getDashboard },
) => {
  app.get<{ Params: { plantaId: string }; Querystring: { dias?: unknown } }>(
    "/api/dashboard/:plantaId", async (request, reply) => {
      const id = request.params.plantaId.trim();
      if (!/^\d+$/.test(id) || BigInt(id) > 2147483647n) {
        return reply.code(400).send({ erro: "ID de planta inválido" });
      }
      const input = request.query.dias;
      const text = typeof input === "string" ? input.trim() : "";
      const parsed = /^[+-]?\d+$/.test(text) ? Number(text) : 0;
      const limit = Number.isInteger(parsed) && parsed >= 1 && parsed <= 30 ? parsed : 10;
      const dashboard = await getDashboard.execute(Number(id), limit);
      if (dashboard === null) return reply.code(404).send({ erro: "Planta não encontrada" });
      return reply.send(dashboard);
    },
  );
};
