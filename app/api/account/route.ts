import { proxy } from "@/lib/proxy";
export async function DELETE(req: Request) {
  return proxy(req, "account");
}
