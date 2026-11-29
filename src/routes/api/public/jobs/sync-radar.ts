import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/sync-radar")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { syncRadarAndAlerts } = await import("@/lib/radar-sync.server");
          const result = await syncRadarAndAlerts();
          return Response.json({ ok: true, ...result });
        } catch (error) {
          console.error("radar sync", error);
          return Response.json({ ok: false, error: "Falha na sincronização" }, { status: 500 });
        }
      },
    },
  },
});
