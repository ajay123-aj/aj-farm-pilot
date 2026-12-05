import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { VISITOR_COOKIE, clientIp, recordVisit, sourceOf } from "@/lib/leads";
import { allow } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";

/**
 * POST /api/visit   (public, sent by the main page)
 *   { "path": "/", "referrer": "https://google.com/", "utmSource": "facebook", "utmCampaign": "dec", "language": "en-IN", "screen": "390x844" }
 * Records a main-page visit for the super admin's Leads page. Sets the "ajf_vid" visitor cookie.
 */
export async function POST(req: Request) {
  const h = await headers();
  const ip = clientIp(h);
  if (!allow(`visit:${ip ?? "?"}`, 60, 3600_000)) return new Response(null, { status: 204 });

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

  const jar = await cookies();
  let vid = jar.get(VISITOR_COOKIE)?.value;
  if (!vid || !/^[a-f0-9]{32}$/.test(vid)) {
    vid = randomBytes(16).toString("hex");
    jar.set(VISITOR_COOKIE, vid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86400 });
  }

  const referrer = str(b.referrer, 255);
  try {
    const session = await getSession();
    await recordVisit({
      visitorId: vid,
      path: str(b.path, 255) ?? "/",
      ip,
      userAgent: h.get("user-agent") ?? "",
      referrer,
      source: sourceOf(referrer, str(b.utmSource, 100), h.get("host")),
      campaign: str(b.utmCampaign, 100),
      language: str(b.language, 16),
      screen: str(b.screen, 16),
      userId: session?.uid ?? null,
    });
  } catch (e) {
    console.error("[visit]", (e as Error).message);
  }
  return new Response(null, { status: 204 });
}
