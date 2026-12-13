import { createClient } from "@supabase/supabase-js";
import { receiveImportRequest } from "@/lib/auto-import-http";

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
  return receiveImportRequest(request, async (token, payload) => {
    const { data, error } = await client.rpc("receive_auto_import", {
      secret_token: token,
      payload,
    });
    if (error) throw error;
    return data;
  });
}
