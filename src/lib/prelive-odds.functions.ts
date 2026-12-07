import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchOddsLeagues, fetchPreliveOdds } from "./prelive-odds.server";

export const getOddsLeagues = createServerFn({ method: "GET" }).handler(() => fetchOddsLeagues());
export const getPreliveOdds = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ league: z.string().regex(/^soccer_[a-z0-9_]+$/).max(100) }).parse(input))
  .handler(({ data }) => fetchPreliveOdds(data.league));