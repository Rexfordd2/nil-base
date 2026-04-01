/**
 * Next.js middleware — authentication gate.
 *
 * Uses Clerk's clerkMiddleware to:
 * - Protect all routes except the public paths listed below.
 * - Redirect unauthenticated users to Clerk's hosted sign-in page.
 *
 * Org-state routing (no active org -> select org, no memberships -> onboarding)
 * is handled at the page/layout level, not here, because it requires DB access.
 *
 * Public paths (no auth required):
 *   /sign-in      — Clerk hosted sign-in
 *   /sign-up      — Clerk hosted sign-up
 *   /api/webhooks — Clerk webhook endpoint (verified via svix signature instead)
 */
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/product",
  "/how-it-works",
  "/for-teams",
  "/book-demo",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/health(.*)",
  "/api/webhooks(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
