import { createFileRoute } from "@tanstack/react-router";
import { syncAllActiveUpsShipments } from "@/lib/ups-sync.server";
import { syncAllActiveFedexShipments } from "@/lib/fedex-sync.server";
import { syncAllActiveDhlShipments } from "@/lib/dhl-sync.server";
import { syncAllActivePurolatorShipments } from "@/lib/purolator-sync.server";

export const Route = createFileRoute("/hooks/refresh-tracking")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Authenticate: requires Bearer token matching a dedicated server-only
        // secret. Never use the Supabase anon/publishable key here — it is
        // bundled into the client JS and is therefore public.
        const authHeader = request.headers.get("authorization");
        const token = authHeader?.replace("Bearer ", "");
        const expected = process.env.TRACKING_WEBHOOK_SECRET;
        if (!token || !expected || token !== expected) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        try {
          const [ups, fedex, dhl, purolator] = await Promise.all([
            syncAllActiveUpsShipments(),
            syncAllActiveFedexShipments(),
            syncAllActiveDhlShipments(),
            syncAllActivePurolatorShipments(),
          ]);
          const results = [...ups, ...fedex, ...dhl, ...purolator];
          const summary = {
            total: results.length,
            ok: results.filter((r) => r.ok).length,
            failed: results.filter((r) => !r.ok).length,
            newEvents: results.reduce((s, r) => s + r.newEvents, 0),
          };
          return new Response(JSON.stringify({ success: true, ...summary, results }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          return new Response(JSON.stringify({ success: false, error: msg }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
