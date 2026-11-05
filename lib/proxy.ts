export async function proxy(req: Request, path: string) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer "))
    return Response.json({ error: "Sign in to continue." }, { status: 401 });
  try {
    const r = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/finance-api/${path}`,
      {
        method: req.method,
        headers: {
          Authorization: authorization,
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          "Content-Type": "application/json",
        },
        ...(req.method === "GET" ? {} : { body: await req.text() }),
        cache: "no-store",
        signal: AbortSignal.timeout(25000),
      },
    );
    return new Response(await r.text(), {
      status: r.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json(
      {
        error:
          "The finance service is unavailable. Your saved data is unchanged. Retry shortly.",
      },
      { status: 503 },
    );
  }
}
