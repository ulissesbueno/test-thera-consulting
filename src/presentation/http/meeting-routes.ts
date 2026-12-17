import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { ListMeetings } from "../../application/use-cases/list-meetings.js";
import type { MeetingFilters, MeetingShift } from "../../domain/meeting.js";

const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() || undefined : value),
  z.string().optional(),
);

const meetingQuerySchema = z.object({
  plantaId: optionalTrimmedString
    .refine(
      (value) =>
        value === undefined ||
        (/^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647),
      "plantaId inválido",
    )
    .transform((value) => (value === undefined ? undefined : Number(value))),
  nivel: optionalTrimmedString
    .transform((value) => value?.toUpperCase())
    .refine((value) => value === undefined || /^N[1-5]$/.test(value), "nivel inválido")
    .transform((value) => value as MeetingFilters["nivel"]),
  turno: optionalTrimmedString.transform((value): MeetingShift | undefined => {
    const normalized = value?.toUpperCase();
    if (normalized === "A" || normalized === "MANHA") return "A";
    if (normalized === "B" || normalized === "TARDE") return "B";
    if (normalized === "C" || normalized === "NOITE") return "C";
    return undefined;
  }),
});

type MeetingRoutesOptions = {
  listMeetings: ListMeetings;
};

export const registerMeetingRoutes: FastifyPluginAsync<MeetingRoutesOptions> = async (
  app,
  { listMeetings },
) => {
  app.get("/api/reunioes", async (request, reply) => {
    const parsed = meetingQuerySchema.safeParse(request.query);

    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      if (field === "plantaId") {
        const received = (request.query as Record<string, unknown>).plantaId;
        return reply.code(400).send({
          erro: "plantaId inválido",
          valor_recebido: received,
        });
      }

      return reply.code(400).send({
        erro: "nivel inválido",
        valores_aceitos: ["N1", "N2", "N3", "N4", "N5"],
      });
    }

    const filters: MeetingFilters = {
      ...(parsed.data.plantaId === undefined ? {} : { plantaId: parsed.data.plantaId }),
      ...(parsed.data.nivel === undefined ? {} : { nivel: parsed.data.nivel }),
      ...(parsed.data.turno === undefined ? {} : { turno: parsed.data.turno }),
    };

    return reply.send(await listMeetings.execute(filters));
  });
};