import { createServerFn } from "@tanstack/react-start";
import { fetchOddsApiFeed } from "./odds-api.server";
export const getOddsApiFeed=createServerFn({method:"GET"}).handler(async()=>fetchOddsApiFeed());
