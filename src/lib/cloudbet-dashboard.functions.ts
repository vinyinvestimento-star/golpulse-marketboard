import { createServerFn } from "@tanstack/react-start";
import { fetchCloudbetDashboardFeed } from "./cloudbet-dashboard.server";
export const getCloudbetDashboardFeed=createServerFn({method:"GET"}).handler(async()=>fetchCloudbetDashboardFeed());
