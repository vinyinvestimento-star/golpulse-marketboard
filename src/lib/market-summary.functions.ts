import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { summarizeLiveMarketContext } from "./market-summary.server";
import type { MarketSummaryResponse } from "./market-summary.types";

function safeSummaryError(error: unknown): string {
  const details = error as { statusCode?: unknown; responseBody?: unknown; message?: unknown };
  if (typeof details.responseBody === "string") {
    try {
      const body = JSON.parse(details.responseBody) as { message?: unknown; error?: { message?: unknown } };
      const message = typeof body.message === "string" ? body.message : body.error?.message;
      if (typeof message === "string" && message.trim()) return message.trim().slice(0, 500);
    } catch {
      // Non-JSON provider details stay on the server.
    }
  }
  if (typeof details.statusCode === "number" && typeof details.message === "string") {
    return details.message.slice(0, 500);
  }
  return "Não foi possível gerar o resumo agora. Tente novamente em instantes.";
}

export const summarizeLiveMarket = createServerFn({ method: "POST" })
  .inputValidator((input: { query: string }) => {
    const query = input.query?.trim();
    if (!query || query.length < 2 || query.length > 200) {
      throw new Error("Informe entre 2 e 200 caracteres.");
    }
    return { query };
  })
  .handler(async ({ data }): Promise<MarketSummaryResponse> => {
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return { ok: false, error: "O resumo com IA ainda não está configurado." };
    try {
      return await summarizeLiveMarketContext(getRequest(), data.query, apiKey);
    } catch (error) {
      return { ok: false, error: safeSummaryError(error) };
    }
  });
