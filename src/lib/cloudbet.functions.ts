import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchCloudbetOdds } from "./cloudbet.server";

const input = z.object({ matches: z.array(z.object({ id: z.string().max(80), home: z.string().max(120), away: z.string().max(120), kickoff: z.number() })).max(40) });

/** Read-only odds feed: no bets, balances or orders. */
export const getCloudbetOdds = createServerFn({ method: "POST" })
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data }) => fetchCloudbetOdds(data.matches));
