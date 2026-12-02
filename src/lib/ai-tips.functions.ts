import { createServerFn } from "@tanstack/react-start";
import { generateFootballTips } from "./ai-tips.server";

export const getFootballTips = createServerFn({ method: "POST" })
  .handler(async () => generateFootballTips());
