import * as keys from "./keys.ts";
import * as market from "./market.ts";
import * as account from "./account.ts";
import * as snapshot from "./snapshot.ts";
const handlers: Record<
  string,
  Record<string, (r: Request) => Promise<Response>>
> = { keys, market, account, snapshot };
Deno.serve(async (req: Request) => {
  const route = new URL(req.url).pathname.split("/").pop()!;
  const fn = handlers[route]?.[req.method];
  if (!fn) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    return await fn(req);
  } catch {
    return Response.json(
      { error: "Request failed. Retry shortly." },
      { status: 500 },
    );
  }
});
