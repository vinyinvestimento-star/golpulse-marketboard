import { createServerFn } from "@tanstack/react-start";
import { fetchCloudbetFeed } from "./cloudbet.server";

export const getCloudbetOdds = createServerFn({ method: "GET" })
  .handler(async () => fetchCloudbetFeed());
