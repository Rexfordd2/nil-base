import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";

const { clerkMiddleware } = vi.hoisted(() => ({
  clerkMiddleware: vi.fn(() => {
    throw new Error("Clerk must not load in demo mode");
  }),
}));

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware,
  createRouteMatcher: () => () => true,
}));

const HTML_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`https://nilbase.io${path}`, { headers });
}

async function loadMiddleware() {
  const { default: middleware } = await import("../../../src/middleware");
  return (req: NextRequest) => middleware(req, {} as never) as Promise<Response>;
}

async function renderBookDemo() {
  const { default: BookDemoPage } = await import("@/app/book-demo/page");
  return renderToStaticMarkup(createElement(BookDemoPage));
}

describe("public demo actions", () => {
  beforeEach(() => {
    vi.resetModules();
    clerkMiddleware.mockClear();
  });

  afterEach(() => {
    delete process.env["DEMO_MODE"];
  });

  describe("in demo mode", () => {
    beforeEach(() => {
      process.env["DEMO_MODE"] = "true";
    });

    it.each(["/sign-in", "/sign-up", "/dashboard", "/sign-in/factor-one"])(
      "answers a browser visit to %s with a readable 404 page instead of JSON",
      async (path) => {
        const middleware = await loadMiddleware();
        const response = await middleware(request(path, { accept: HTML_ACCEPT }));

        expect(response.status).toBe(404);
        expect(response.headers.get("content-type")).toContain("text/html");
        const body = await response.text();
        expect(body).toContain("This page is not part of the public demo");
        expect(body).toContain('href="/demo"');
        expect(body).toContain('href="https://athletehouze.com/"');
        expect(body).not.toContain('"error"');
        expect(clerkMiddleware).not.toHaveBeenCalled();
      },
    );

    it("keeps the JSON 404 for API calls, prefetches, and non-browser requests", async () => {
      const middleware = await loadMiddleware();
      const cases = [
        request("/api/deals", { accept: HTML_ACCEPT }),
        request("/sign-in", { accept: "*/*", rsc: "1" }),
        request("/dashboard", { accept: "*/*" }),
      ];
      for (const req of cases) {
        const response = await middleware(req);
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: "This preview serves the public simulated demo only." });
      }
    });

    it("still serves the demo paths", async () => {
      const middleware = await loadMiddleware();
      for (const path of ["/demo", "/book-demo", "/product", "/how-it-works", "/for-teams"]) {
        const response = await middleware(request(path, { accept: HTML_ACCEPT }));
        expect(response.status).toBe(200);
        expect(response.headers.get("x-middleware-next")).toBe("1");
      }
    });

    it("explains Book Demo without linking to sign-in or sign-up", async () => {
      const html = await renderBookDemo();

      expect(html).toContain("Access requests are not open on this site");
      expect(html).toContain('href="/demo"');
      expect(html).toContain('href="https://athletehouze.com/"');
      expect(html).not.toContain('href="/sign-up"');
      expect(html).not.toContain('href="/sign-in"');
      expect(html).not.toContain("Join waitlist");
    });

    it("points the private beta call to action at the simulated demo", async () => {
      const { PrivateBetaLink } = await import("@/components/private-beta-link");
      const html = renderToStaticMarkup(createElement(PrivateBetaLink, { liveLabel: "Book a demo", className: "x" }));

      expect(html).toBe('<a class="x" href="/demo">Open the simulated demo</a>');
    });
  });

  describe("in live mode", () => {
    it("keeps the private beta signup on Book Demo", async () => {
      const html = await renderBookDemo();

      expect(html).toContain("Request private beta access");
      expect(html).toContain('href="/sign-up"');
      expect(html).toContain('href="/sign-in"');
    });

    it("keeps the Book a demo call to action", async () => {
      const { PrivateBetaLink } = await import("@/components/private-beta-link");
      const html = renderToStaticMarkup(createElement(PrivateBetaLink, { liveLabel: "Book a demo", className: "x" }));

      expect(html).toBe('<a class="x" href="/book-demo">Book a demo</a>');
    });
  });
});
