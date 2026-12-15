import { NextRequest, NextResponse } from "next/server";

/**
 * Serves the CC Scanner page (github.com/amitra123456/cc-scanner, folder docs/) under /cc/ on this site,
 * so the /cc-scanner tab always shows that repo's current page and its latest daily scan with no copy kept here.
 *
 * Only the files listed in ALLOWED are served, always from that one repository. Anything else is a 404.
 */

const SOURCE = "https://raw.githubusercontent.com/amitra123456/cc-scanner/main/docs/";
const ALLOWED = /^(index\.html|app\.js|style\.css|data\/[a-z0-9_-]+\.json)$/;
const TEXT_SCALE = 0.88;
const TYPES:Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
};

export async function GET(_req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).join("/");
  if (!ALLOWED.test(path)) return new NextResponse("Not found", { status: 404 });

  let upstream: Response;
  try {
    upstream = await fetch(SOURCE + path, { next: { revalidate: 300 } });
  } catch {
    return new NextResponse("The scanner source could not be reached.", { status: 502 });
  }
  if (!upstream.ok) return new NextResponse("Not found", { status: upstream.status === 404 ? 404 : 502 });

  let body = await upstream.text();
  // This site is dark only; the scanner follows the visitor's system setting. Use its dark palette here.
  if (path === "style.css") {
    body = body.replace("@media (prefers-color-scheme: dark)", "@media all");
    // Smaller text inside this site's tab: every font size scaled by TEXT_SCALE, never below 11px (the site minimum).
    body = body.replace(/(font(?:-size)?:\s*)(\d+(?:\.\d+)?)px/g, (_m, prefix: string, px: string) => {
      const scaled = Math.max(11, Math.round(parseFloat(px) * TEXT_SCALE * 2) / 2);
      return `${prefix}${scaled}px`;
    });
  }

  return new NextResponse(body, {
    headers: {
      "Content-Type": TYPES[path.split(".").pop() || ""] || "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
