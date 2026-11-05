import { createClient } from "npm:@supabase/supabase-js@2";
import { authorize, failure, ApiError } from "./server.ts";
export async function DELETE(req: Request) {
  try {
    const { admin, user } = await authorize(req);
    const body = await req.json();
    if (
      body.confirmation !== "DELETE MY ACCOUNT" ||
      typeof body.password !== "string"
    )
      throw new ApiError("Enter the confirmation and your current password.");
    const authClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await authClient.auth.signInWithPassword({
      email: user.email!,
      password: body.password,
    });
    if (error || data.user?.id !== user.id)
      throw new ApiError("Your current password is incorrect.", 403);
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError)
      throw new ApiError(
        "Your account could not be deleted. Retry shortly.",
        503,
      );
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
