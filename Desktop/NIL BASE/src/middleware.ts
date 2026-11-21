/**
 * Next.js middleware — authentication gate.
 *
 * DEMO_MODE=true serves only the public simulated demo and health check.
 * Other paths return 404: an explanation page for browser navigations and
 * JSON for API, prefetch, and other requests.
 * Clerk is imported only for live mode, so a demo preview does not need
 * production Clerk credentials.
 */
import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import { isDemoModeEnabled } from "@/lib/demo-mode";
import { demoUnavailableHtml } from "@/lib/demo-unavailable-page";

const DEMO_PATHS = ["/", "/product", "/how-it-works", "/for-teams", "/book-demo", "/demo", "/api/health"];

function isDemoPath(pathname: string): boolean {
  return DEMO_PATHS.some((path) => pathname === path || (path !== "/" && pathname.startsWith(`${path}/`)));
}

function isBrowserNavigation(req: NextRequest): boolean {
  if (req.nextUrl.pathname.startsWith("/api/") || req.headers.get("rsc") === "1") return false;
  return req.headers.get("accept")?.includes("text/html") ?? false;
}

function demoOnly(req: NextRequest) {
  if (req.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/demo", req.url));
  }
  if (!isDemoPath(req.nextUrl.pathname)) {
    if (isBrowserNavigation(req)) {
      return new NextResponse(demoUnavailableHtml(), {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    return NextResponse.json(
      { error: "This preview serves the public simulated demo only." },
      { status: 404 },
    );
  }
  return NextResponse.next();
}

async function liveMiddleware(req: NextRequest, event: NextFetchEvent) {
  const { clerkMiddleware, createRouteMatcher } = await import("@clerk/nextjs/server");
  const isPublicRoute = createRouteMatcher([
    "/",
    "/product",
    "/how-it-works",
    "/for-teams",
    "/book-demo",
    "/demo(.*)",
    "/sign-in(.*)",
    "/sign-up(.*)",
    "/api/health(.*)",
    "/api/webhooks(.*)",
  ]);

  const handler = clerkMiddleware(async (auth, request) => {
    if (!isPublicRoute(request)) {
      await auth.protect();
    }
  });

  return handler(req, event);
}

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  if (isDemoModeEnabled()) return demoOnly(req);
  return liveMiddleware(req, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
