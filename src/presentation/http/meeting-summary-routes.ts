import type { FastifyPluginAsync } from "fastify";
import type { GetMeetingSummary } from "../../application/use-cases/get-meeting-summary.js";

const MAX_BIGINT = 9223372036854775807n;

type MeetingSummaryRoutesOptions = {
  getMeetingSummary: GetMeetingSummary;
};

export const registerMeetingSummaryRoutes: FastifyPluginAsync<MeetingSummaryRoutesOptions> = async (
  app,
  { getMeetingSummary },
) => {
  app.get<{ Params: { id: string } }>("/api/reunioes/:id/resumo", async (request, reply) => {
    const { id } = request.params;

    if (!/^\d+$/.test(id) || BigInt(id) > MAX_BIGINT) {
      return reply.code(400).send({ erro: "ID de reunião inválido" });
    }

    const summary = await getMeetingSummary.execute(id);
    if (summary === null) {
      return reply.code(404).send({ erro: "Reunião não encontrada" });
    }

    return reply.send(summary);
  });
};