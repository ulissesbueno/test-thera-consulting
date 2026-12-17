import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import type { ListOccurrences } from "../../application/use-cases/list-occurrences.js";

const optionalString = z.preprocess(
  (value) => typeof value === "string" ? value.trim() || undefined : value,
  z.string().optional(),
);

const piapQuery = z.object({
  status: optionalString.transform((value) => value?.toUpperCase())
    .refine((value) => value === undefined || /^[A-Z0-9_]+$/.test(value)),
  top3: optionalString.transform((value) => {
    const normalized = value?.toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "sim") return true;
    if (normalized === "false" || normalized === "0" || normalized === "nao") return false;
    return undefined;
  }),
});

const level = optionalString.transform((value) => value?.toUpperCase())
  .refine((value) => value === undefined || /^N[1-5]$/.test(value));
const escalationQuery = z.object({ nivelOrigem: level, nivelDestino: level });

export const registerOccurrenceRoutes: FastifyPluginAsync<{ listOccurrences: ListOccurrences }> =
  async (app, { listOccurrences }) => {
    app.get("/api/piaps", async (request, reply) => {
      const parsed = piapQuery.safeParse(request.query);
      if (!parsed.success) return reply.code(400).send({ erro: "Filtro de status inválido" });
      return reply.send(await listOccurrences.piaps({
        ...(parsed.data.status === undefined ? {} : { status: parsed.data.status }),
        ...(parsed.data.top3 === undefined ? {} : { top3: parsed.data.top3 }),
      }));
    });

    app.get("/api/escalonamentos", async (request, reply) => {
      const parsed = escalationQuery.safeParse(request.query);
      if (!parsed.success) {
        const field = parsed.error.issues[0]?.path[0];
        return reply.code(400).send({
          erro: field === "nivelDestino" ? "nivelDestino inválido" : "nivelOrigem inválido",
        });
      }
      return reply.send(await listOccurrences.escalations({
        ...(parsed.data.nivelOrigem === undefined ? {} : { nivelOrigem: parsed.data.nivelOrigem }),
        ...(parsed.data.nivelDestino === undefined ? {} : { nivelDestino: parsed.data.nivelDestino }),
      }));
    });
  };
