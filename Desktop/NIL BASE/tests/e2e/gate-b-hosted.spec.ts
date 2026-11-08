import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClerkClient } from "@clerk/backend";
import { PrismaClient } from "@prisma/client";
import { expect as playwrightExpect, test, type Browser, type Page } from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 45_000 });
const statePath = path.join(os.tmpdir(), "nil-hosted-journey.json");
const roster: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(os.tmpdir(), "nil-clerk-roster.json"), "utf8"),
);

function clerkSecret(): string {
  const envFile = process.env.NIL_ENV_FILE;
  if (!envFile) throw new Error("NIL_ENV_FILE is required.");
  const line = fs
    .readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.startsWith("CLERK_SECRET_KEY="));
  if (!line?.includes("sk_test_")) throw new Error("Development Clerk secret is required.");
  return line.slice("CLERK_SECRET_KEY=".length).trim().replace(/^["']|["']$/g, "");
}

const clerk = createClerkClient({ secretKey: clerkSecret() });

async function ticketFor(label: string): Promise<string> {
  const [firstName, middle, lastName] = label.split(" ");
  const users = await clerk.users.getUserList({ limit: 20 });
  const user = users.data.find(
    (item) => item.firstName === firstName && item.lastName === `${middle} ${lastName}`,
  );
  if (!user) throw new Error(`Development user was not found: ${label}`);
  const token = await clerk.signInTokens.createSignInToken({ userId: user.id, expiresInSeconds: 600 });
  if (!token.token) throw new Error(`Sign-in token was not issued for ${label}`);
  return token.token;
}

async function signIn(page: Page, label: string, orgName?: string, role?: string): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await ticketFor(label);
    await page.goto(`/sign-in?__clerk_ticket=${encodeURIComponent(token)}`, {
      waitUntil: "commit",
      timeout: 90_000,
    });
    try {
      await page.waitForFunction(
        () => Boolean((window as unknown as { Clerk?: { user?: unknown } }).Clerk?.user),
        null,
        { timeout: 45_000 },
      );
      break;
    } catch (error) {
      const state = await page.evaluate(() => ({
        path: location.pathname,
        text: (document.body?.innerText ?? "").replace(/\s+/g, " ").slice(0, 240),
      }));
      if (attempt === 1) throw new Error(`Sign-in did not finish: ${JSON.stringify(state)}`, { cause: error });
    }
  }
  await page.goto("/select-organization", { waitUntil: "domcontentloaded", timeout: 120_000 });
  if (!orgName) return;
  const button = page.getByRole("button", { name: new RegExp(orgName) });
  await expect(button).toBeVisible({ timeout: 60_000 });
  if (role) await expect(button).toContainText(role);
  await button.click();
  if (role === "ATHLETE") return;
  await page.waitForURL(/\/dashboard/, { timeout: 120_000 });
}

async function asActor(
  browser: Browser,
  label: string,
  orgName: string | undefined,
  role: string | undefined,
  run: (page: Page) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext();
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (!url.includes(".vercel.app")) {
      await route.continue();
      return;
    }
    const headers = {
      ...route.request().headers(),
      "x-vercel-protection-bypass": process.env.NIL_VERCEL_BYPASS ?? "",
      "x-vercel-set-bypass-cookie": "true",
    };
    await route.continue({ headers });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  page.setDefaultNavigationTimeout(120_000);
  page.on("console", (message) => {
    const text = message.text().replace(/eyJ[A-Za-z0-9._-]+/g, "[token]");
    if (message.type() === "error" || /clerk|origin|blocked/i.test(text)) {
      console.log(`BROWSER ${message.type()} ${text.slice(0, 220)}`);
    }
  });
  page.on("pageerror", (error) => console.log(`PAGEERROR ${error.message.slice(0, 220)}`));
  page.on("requestfailed", (request) => {
    console.log(`FAILED ${request.url().slice(0, 140)} ${request.failure()?.errorText ?? ""}`);
  });
  try {
    await signIn(page, label, orgName, role);
    await run(page);
  } finally {
    await context.close();
  }
}

function journey(): { athleteUrl: string; dealUrl: string; portalUrl: string; guardianUrl: string } {
  return JSON.parse(fs.readFileSync(statePath, "utf8"));
}

test.describe.configure({ mode: "serial" });

test("hosted owner creates the athlete, date, guardian, and deal", async ({ browser }) => {
  test.setTimeout(700_000);
  await asActor(browser, "QA OWNER 1", "Gate B Organization A", "OWNER", async (page) => {
    for (const [label, role] of [
      ["QA ATHLETE 1", "ATHLETE"],
      ["QA ADVISOR 1", "ADVISOR"],
      ["QA REVIEWER 1", "REVIEWER"],
    ] as const) {
      await page.goto("/dashboard/invite", { waitUntil: "domcontentloaded" });
      await page.locator("#role").selectOption(role);
      await page.locator("#email").fill(roster[label] ?? "");
      await page.getByRole("button", { name: "Send invitation" }).click();
      await expect(page.getByText(roster[label] ?? "missing")).toBeVisible();
    }
  });
  await asActor(browser, "QA ATHLETE 1", "Gate B Organization A", "ATHLETE", async () => {});
  await asActor(browser, "QA ADVISOR 1", "Gate B Organization A", "ADVISOR", async () => {});
  await asActor(browser, "QA REVIEWER 1", "Gate B Organization A", "REVIEWER", async () => {});
  await asActor(browser, "QA OWNER 2", "Gate B Organization B", "OWNER", async () => {});
  await asActor(browser, "QA VIEWER 1", undefined, undefined, async (page) => {
    await expect(page.getByRole("button", { name: /Gate B Organization A/ })).toHaveCount(0);
  });
  await asActor(browser, "QA OWNER 1", "Gate B Organization A", "OWNER", async (page) => {
    await page.goto("/dashboard/athletes", { waitUntil: "domcontentloaded" });
    const existing = page.getByRole("link", { name: "Casey Lane" });
    if (await existing.count()) {
      await existing.first().click();
    } else {
      await page.goto("/dashboard/athletes/new", { waitUntil: "domcontentloaded" });
      await page.locator("#firstName").fill("Casey");
      await page.locator("#lastName").fill("Lane");
      await page.locator("#sport").fill("Football");
      await page.locator("#dateOfBirth").fill("2010-04-12");
      await page.getByRole("button", { name: "Create athlete" }).click();
    }
    await page.waitForURL(/\/dashboard\/athletes\/[0-9a-f-]+$/);
    const athleteUrl = new URL(page.url()).pathname;
    await expect(page.getByText("Apr 12, 2010")).toBeVisible();
    await page.locator("#portal-email").fill(roster["QA ATHLETE 1"] ?? "");
    await page.getByRole("button", { name: "Link athlete portal" }).click();
    await expect(page).not.toHaveURL(/formError/);
    await page.getByText("+ Add guardian").click();
    await page.locator("#guardian-name").fill("QA Guardian 1");
    await page.locator("#guardian-relationship").fill("Parent");
    await page.locator("#guardian-email").fill(roster["QA VIEWER 1"] ?? "");
    await page.getByRole("button", { name: "Add guardian" }).click();
    await expect(page.getByText("Login linked.")).toBeVisible();
    await page.getByRole("button", { name: "Save access" }).click();
    await expect(page.getByText("Could not save guardian access.")).toHaveCount(0);

    await page.goto(`${athleteUrl}/deals/new`, { waitUntil: "domcontentloaded" });
    await page.locator("#title").fill("Fieldnote camp appearance");
    await page.locator("#counterpartyName").fill("Fieldnote Camp");
    await page.locator("#category").selectOption("APPEARANCE");
    await page.locator("#startDate").fill("2026-12-01");
    await page.locator("#endDate").fill("2026-12-02");
    await page.getByRole("button", { name: "Create deal" }).click();
    await page.waitForURL(/\/deals\/[0-9a-f-]+$/);
    const dealUrl = new URL(page.url()).pathname;
    const athleteId = athleteUrl.split("/").pop() ?? "";
    const record = await hostedRecord(athleteId);
    fs.writeFileSync(
      statePath,
      JSON.stringify({
        athleteUrl,
        dealUrl,
        portalUrl: `/portal?orgId=${record.orgId}`,
        guardianUrl: `/portal/guardian?orgId=${record.orgId}&athleteId=${athleteId}`,
        athleteId,
        dob: record.dob,
      }),
    );
  });
});

async function hostedRecord(athleteId: string): Promise<{ orgId: string; dob: string }> {
  const raw = fs.readFileSync(path.join(os.tmpdir(), "nil-direct-url.txt"));
  const text = raw[0] === 0xff ? raw.toString("utf16le") : raw.toString("utf8");
  const url = new URL(text.replace(/^\uFEFF/, "").trim());
  if (url.hostname !== "ep-gentle-sound-bb6729ge.c-15.us-east-1.aws.neon.tech" || url.pathname !== "/nil_base_gate_b") {
    throw new Error("Hosted lookup refused because the database identity did not match QA.");
  }
  process.env.DATABASE_URL = url.toString();
  const db = new PrismaClient();
  try {
    const athlete = await db.athlete.findFirst({ where: { id: athleteId } });
    if (!athlete?.dateOfBirth) throw new Error("Hosted athlete was not stored.");
    return { orgId: athlete.organizationId, dob: athlete.dateOfBirth.toISOString().slice(0, 10) };
  } finally {
    await db.$disconnect();
  }
}

test("hosted athlete, guardian, and organization isolation", async ({ browser }) => {
  test.setTimeout(420_000);
  const { portalUrl, guardianUrl, athleteUrl, dealUrl } = journey();
  await asActor(browser, "QA ATHLETE 1", "Gate B Organization A", "ATHLETE", async (page) => {
    await page.goto(portalUrl, { waitUntil: "commit", timeout: 180_000 });
    await expect(page.getByRole("heading", { name: "Casey Lane" })).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toBeVisible();
  });
  await asActor(browser, "QA VIEWER 1", undefined, undefined, async (page) => {
    await page.goto(guardianUrl, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Guardian view for Casey" })).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toBeVisible();
    await page.goto(athleteUrl, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Casey Lane" })).toHaveCount(0);
  });
  await asActor(browser, "QA ATHLETE 2", undefined, undefined, async (page) => {
    await page.goto(guardianUrl, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("This guardian login is not linked to the athlete.")).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });
  await asActor(browser, "QA OWNER 2", "Gate B Organization B", "OWNER", async (page) => {
    const response = await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });
});

test("hosted evidence upload, revision, packet, and download", async ({ browser }) => {
  test.setTimeout(700_000);
  const { dealUrl } = journey();
  const notePath = path.join(os.tmpdir(), "nil-hosted-note.txt");
  const note = "Fictional appearance note for hosted Gate B testing. No personal information.";
  fs.writeFileSync(notePath, note);
  await asActor(browser, "QA ADVISOR 1", "Gate B Organization A", "ADVISOR", async (page) => {
    await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    const move = page.getByRole("button", { name: "Move to In Review" });
    if (await move.count()) await move.click();
    await expect(page.getByText("Current status: In Review")).toBeVisible();
    await page.locator("#deal-document").setInputFiles({
      name: "nil-hosted-note.exe",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("MZ fictional"),
    });
    await page.getByRole("button", { name: "Upload document" }).click();
    await expect(page.getByText("File type not allowed. Accepted types: PDF, Word, plain text, JPEG, PNG.")).toBeVisible();
    await expect(page.getByText("nil-hosted-note.exe")).toHaveCount(0);
  });
  await asActor(browser, "QA REVIEWER 1", "Gate B Organization A", "REVIEWER", async (page) => {
    await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    await page.getByText("Add risk issue").click();
    await page.getByPlaceholder("e.g. MISSING_BUSINESS_PURPOSE").fill("NEED_APPEARANCE_NOTE");
    await page.locator("select[name='severity']").selectOption("HIGH");
    await page.getByPlaceholder("What should the team do to resolve this issue?").fill(
      "Attach the fictional appearance note before the packet is generated.",
    );
    await page.getByRole("button", { name: "Add issue" }).click();
    await expect(page.getByText("NEED_APPEARANCE_NOTE")).toBeVisible();
  });
  await asActor(browser, "QA ADVISOR 1", "Gate B Organization A", "ADVISOR", async (page) => {
    await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    let stalled = false;
    await page.route("**/*neon.tech/**", async (route) => {
      if (!stalled && route.request().method() === "PUT") {
        stalled = true;
        await new Promise((resolve) => setTimeout(resolve, 9_000));
        await route.abort();
        return;
      }
      await route.continue();
    });
    await page.locator("#deal-document").setInputFiles(notePath);
    await page.getByRole("button", { name: "Upload document" }).click();
    await expect(page.getByText("The file was not stored. The deal record was not changed.")).toBeVisible({
      timeout: 20_000,
    });
    await page.unroute("**/*neon.tech/**");
    await page.reload();
    await expect(page.getByText("nil-hosted-note.txt")).toHaveCount(0);
    await expect(page.getByText("Current status: In Review")).toBeVisible();
    await page.locator("#deal-document").setInputFiles(notePath);
    await page.getByRole("button", { name: "Upload document" }).click();
    await expect(page.getByText("Document stored for this organization.")).toBeVisible();
    await expect(page.getByText("nil-hosted-note.txt")).toBeVisible();
  });
  await asActor(browser, "QA REVIEWER 1", "Gate B Organization A", "REVIEWER", async (page) => {
    await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("nil-hosted-note.txt")).toBeVisible();
    const download = page.waitForResponse(
      (response) =>
        response.url().includes("storage.c-15.us-east-1.aws.neon.tech") &&
        response.request().method() === "GET",
      { timeout: 60_000 },
    );
    await page.getByRole("button", { name: "Download" }).click();
    const stored = await download;
    expect(stored.status()).toBe(200);
    expect(await stored.text()).toContain("Fictional appearance note");
    await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    await page.getByText("Resolve", { exact: true }).click();
    await page.getByPlaceholder("Describe how this issue was resolved").fill(
      "The fictional appearance note is attached.",
    );
    await page.getByRole("button", { name: "Mark resolved" }).click();
    await expect(page.getByText("The fictional appearance note is attached.")).toBeVisible();
  });
  await asActor(browser, "QA ADVISOR 1", "Gate B Organization A", "ADVISOR", async (page) => {
    await page.goto(`${dealUrl}/packet`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Generate packet" }).click();
    await expect(page.getByRole("heading", { name: /Version 1/ })).toBeVisible();
    await expect(page.getByText("1 document included")).toBeVisible();
  });
  await asActor(browser, "QA OWNER 2", "Gate B Organization B", "OWNER", async (page) => {
    const response = await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(404);
    await expect(page.getByText("nil-hosted-note.txt")).toHaveCount(0);
  });
});

test("hosted mobile layout and keyboard reach the deal", async ({ browser }) => {
  test.setTimeout(180_000);
  const { dealUrl } = journey();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (!url.includes(".vercel.app")) {
      await route.continue();
      return;
    }
    await route.continue({
      headers: {
        ...route.request().headers(),
        "x-vercel-protection-bypass": process.env.NIL_VERCEL_BYPASS ?? "",
        "x-vercel-set-bypass-cookie": "true",
      },
    });
  });
  const page = await context.newPage();
  try {
    await signIn(page, "QA ADVISOR 1", "Gate B Organization A", "ADVISOR");
    await page.goto(dealUrl, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Fieldnote camp appearance" })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toBeVisible();
  } finally {
    await context.close();
  }
});
