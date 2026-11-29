import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const updateSchema = z.object({
  update_id: z.number().int().nonnegative(),
  message: z.object({
    text: z.string().max(4096).optional(),
    chat: z.object({ id: z.number().int() }).passthrough(),
    from: z.object({ username: z.string().max(64).optional() }).passthrough().optional(),
  }).passthrough().optional(),
  edited_message: z.object({
    text: z.string().max(4096).optional(),
    chat: z.object({ id: z.number().int() }).passthrough(),
    from: z.object({ username: z.string().max(64).optional() }).passthrough().optional(),
  }).passthrough().optional(),
}).passthrough();

async function validTelegramSecret(request: Request, connectionKey: string): Promise<boolean> {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = createHash("sha256").update(`telegram-webhook:${connectionKey}`).digest();
  const provided = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  const actual = createHash("sha256").update(provided).digest();
  return timingSafeEqual(actual, expected);
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const connectionKey = process.env["TELEGRAM_API_KEY"];
        if (!connectionKey) return new Response("Telegram não configurado", { status: 500 });
        if (!(await validTelegramSecret(request, connectionKey))) {
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const parsed = updateSchema.safeParse(await request.json());
          if (!parsed.success) return Response.json({ ok: true, ignored: true });
          const { handleTelegramUpdate } = await import("@/lib/telegram.server");
          await handleTelegramUpdate(parsed.data);
          return Response.json({ ok: true });
        } catch (error) {
          console.error("telegram webhook", error);
          return Response.json({ ok: false, error: "Falha ao processar mensagem" }, { status: 500 });
        }
      },
    },
  },
});
