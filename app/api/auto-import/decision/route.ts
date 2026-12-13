import { createClient } from "@supabase/supabase-js";
import { receiveDecisionRequest } from "@/lib/auto-import-http";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
    return Response.json(
      { error: "Import service is not configured." },
      { status: 503 },
    );
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return receiveDecisionRequest(request, async (token, payload) => {
    const { data, error } = await client.rpc("decide_auto_import", {
      secret_token: token,
      import_event_id: payload.event_id,
      decision: payload.decision,
      category_name: payload.decision === "save" ? payload.category : null,
    });
    if (error) throw error;
    return data;
  });
}
