import { createServerFn } from "@tanstack/react-start";
import { diagnoseMarket } from "./diagnosis.server";
import type { DiagnosisResponse } from "./diagnosis.types";

export const getDiagnosis = createServerFn({ method: "POST" })
  .inputValidator((input: { marketId: string }) => {
    const marketId = String(input.marketId ?? "").trim();
    if (!/^\d{1,20}$/.test(marketId)) throw new Error("Mercado inválido.");
    return { marketId };
  })
  .handler(async ({ data }): Promise<DiagnosisResponse> => diagnoseMarket(data.marketId));
