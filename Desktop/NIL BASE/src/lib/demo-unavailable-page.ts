import { ATHLETE_HOUZE_HOME_URL } from "@/lib/athlete-houze";

export const DEMO_UNAVAILABLE_TITLE = "This page is not part of the public demo";

/**
 * Plain HTML so the demo-mode middleware can answer a browser without
 * rendering any private route or loading Clerk.
 */
export function demoUnavailableHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Not available on the public demo | NIL Base</title>
<style>
  body { margin: 0; background: #020617; color: #e2e8f0; font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  .bar { border-bottom: 1px solid #1e293b; padding: 0 16px; }
  .bar a { display: inline-flex; min-height: 36px; align-items: center; gap: 8px; color: #cbd5e1; font-size: 11px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; text-decoration: none; }
  .bar a:hover { color: #fff; }
  main { max-width: 640px; margin: 0 auto; padding: 48px 16px; }
  .panel { border: 1px solid rgba(148, 163, 184, 0.16); border-radius: 14px; background: #0f172a; padding: 24px; }
  .kicker { margin: 0; color: #94a3b8; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; }
  h1 { margin: 6px 0 0; font-size: 26px; line-height: 1.25; color: #f1f5f9; }
  p { font-size: 14px; line-height: 1.6; color: #cbd5e1; }
  .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 20px; }
  .primary, .secondary { border-radius: 6px; padding: 8px 16px; font-size: 14px; text-decoration: none; }
  .primary { background: #3b82f6; color: #fff; font-weight: 600; }
  .secondary { border: 1px solid #475569; color: #e2e8f0; }
</style>
</head>
<body>
<div class="bar"><a href="${ATHLETE_HOUZE_HOME_URL}" data-testid="athlete-houze-return-link"><span aria-hidden="true">←</span>Return to Athlete Houze</a></div>
<main>
  <section class="panel">
    <p class="kicker">Public simulated demo</p>
    <h1>${DEMO_UNAVAILABLE_TITLE}</h1>
    <p>This site only runs the NIL Base simulated demo. Sign-in, account creation, and organization workspaces are not open here.</p>
    <div class="actions">
      <a class="primary" href="/demo">Open the simulated demo</a>
      <a class="secondary" href="/book-demo">About private beta access</a>
    </div>
  </section>
</main>
</body>
</html>`;
}
