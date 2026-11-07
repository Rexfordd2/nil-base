import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { auth } = vi.hoisted(() => ({
  auth: vi.fn(async () => {
    throw new Error("Clerk auth must not run in demo mode");
  }),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth,
  clerkMiddleware: (handler: (authArg: unknown, req: NextRequest) => Promise<unknown>) => {
    return async (req: NextRequest) => {
      await handler(async () => ({ userId: null }), req);
      return new Response(null, { status: 200 });
    };
  },
  createRouteMatcher: () => () => true,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

describe("demo root route", () => {
  beforeEach(() => {
    vi.resetModules();
    auth.mockReset();
    auth.mockImplementation(async () => {
      throw new Error("Clerk auth must not run in demo mode");
    });
    delete process.env["CLERK_SECRET_KEY"];
    delete process.env["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"];
    delete process.env["CLERK_WEBHOOK_SECRET"];
  });

  it("redirects the root page to /demo without Clerk credentials", async () => {
    process.env["DEMO_MODE"] = "true";
    const { default: RootPage } = await import("@/app/page");

    await expect(RootPage()).rejects.toThrow("REDIRECT:/demo");
    expect(auth).not.toHaveBeenCalled();
  });

  it("redirects a root request in middleware before the page runs", async () => {
    process.env["DEMO_MODE"] = "true";
    const { default: middleware } = await import("../../../src/middleware");
    const response = await middleware(new NextRequest("https://nilbase.io/"), {} as never);

    expect(response?.status).toBe(307);
    expect(response?.headers.get("location")).toBe("https://nilbase.io/demo");
    expect(auth).not.toHaveBeenCalled();
  });

  it("leaves the root request on the normal authentication path when demo mode is off", async () => {
    delete process.env["DEMO_MODE"];
    const { default: middleware } = await import("../../../src/middleware");
    const response = await middleware(new NextRequest("https://nilbase.io/"), {} as never);

    expect(response?.headers.get("location")).not.toBe("https://nilbase.io/demo");
  });
});
