import { createServerFn } from "@tanstack/react-start";
import { fetchCompletedMatches } from "./results.server";
import type { CompletedMatchesResponse } from "./results.types";

export const getCompletedMatches = createServerFn({ method: "GET" })
  .inputValidator((input: { date: string }) => {
    const date = String(input.date ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
      throw new Error("Data inválida.");
    }
    return { date };
  })
  .handler(async ({ data }): Promise<CompletedMatchesResponse> => fetchCompletedMatches(data.date));
