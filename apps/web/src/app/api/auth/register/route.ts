import { publicRoute } from "@/server/route-kit";
import { registerPendingAccount } from "@/server/register";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = publicRoute(({ request, body }) =>
  registerPendingAccount(body, {
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip"),
  }),
  202,
);
