import { validatePkmnKey } from "./pokemon.ts";
import { z } from "npm:zod@4";
import {
  authorize,
  encrypt,
  decrypt,
  jsonFetch,
  readyForKeys,
  failure,
  ApiError,
  notifyFailure,
} from "./server.ts";
const input = z.object({
  provider: z.enum(["stocks", "pokemon", "gold", "pkmnprices"]),
  key: z.string().trim().min(5).max(500).optional(),
  reveal: z.boolean().optional(),
});
export async function GET(req: Request) {
  try {
    const { admin, user } = await authorize(req);
    const { data, error } = await admin
      .from("api_keys")
      .select("provider,updated_at")
      .eq("user_id", user.id);
    if (error) throw new ApiError("Could not load API connections.", 503);
    return Response.json(
      { keys: data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  let userId = "";
  let provider = "";
  try {
    const { admin, user } = await authorize(req);
    userId = user.id;
    const parsed = input.safeParse(await req.json());
    if (!parsed.success)
      throw new ApiError("Enter a valid provider and API key.");
    const body = parsed.data;
    provider = body.provider === "pokemon" ? "pkmnprices" : body.provider;
    if (provider === "gold")
      throw new ApiError("Gold API live prices do not require an API key.");
    await readyForKeys();
    if (body.reveal) {
      const { data, error } = await admin
        .from("api_keys")
        .select("encrypted_key")
        .eq("user_id", user.id)
        .eq("provider", provider)
        .maybeSingle();
      if (error) throw new ApiError("Could not reveal this key.", 503);
      return Response.json(
        { key: data ? decrypt(data.encrypted_key) : "" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!body.key) throw new ApiError("Enter your API key.");
    if (provider === "stocks") {
      const d = await jsonFetch(
        `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=IBM&apikey=${encodeURIComponent(body.key)}`,
      );
      if (!Number(d["Global Quote"]?.["05. price"]))
        throw new ApiError(
          "This key could not be validated. Check the key and provider quota.",
          400,
          "key_problem",
        );
    } else await validatePkmnKey(user.id, body.key);
    const { error } = await admin.from("api_keys").upsert({
      user_id: user.id,
      provider,
      encrypted_key: encrypt(body.key),
      updated_at: new Date().toISOString(),
    });
    if (error)
      throw new ApiError(
        "The key was validated but could not be saved. Retry.",
        503,
      );
    return Response.json({ ok: true });
  } catch (e) {
    if (userId) await notifyFailure(userId, provider, e);
    return failure(e);
  }
}
