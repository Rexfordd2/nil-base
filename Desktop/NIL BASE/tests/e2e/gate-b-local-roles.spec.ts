import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClerkClient } from "@clerk/backend";
import { expect as playwrightExpect, test, type Browser, type Page } from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 45_000 });

const ORG_A = "7494a1b9-d928-4b9b-907e-9023e4007694";
const ATHLETE = "02506891-7065-4fd2-8703-7d192e74de92";
const DEAL = "4a4bd946-09ce-47f1-aa39-1e3a8a0dc4fa";
const ATHLETE_URL = `/dashboard/athletes/${ATHLETE}`;
const DEAL_URL = `${ATHLETE_URL}/deals/${DEAL}`;
const GUARDIAN_URL = `/portal/guardian?orgId=${ORG_A}&athleteId=${ATHLETE}`;
const PORTAL_URL = `/portal?orgId=${ORG_A}`;
const ORG_A_NAME = "Gate B Organization A";
const ORG_B_NAME = "Gate B Organization B";

const roster: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(os.tmpdir(), "nil-clerk-roster.json"), "utf8"),
);

function clerkSecret(): string {
  if (process.env.CLERK_SECRET_KEY) return process.env.CLERK_SECRET_KEY;
  const envFile = process.env.NIL_ENV_FILE;
  if (!envFile) throw new Error("CLERK_SECRET_KEY or NIL_ENV_FILE is required.");
  const line = fs
    .readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.startsWith("CLERK_SECRET_KEY="));
  if (!line) throw new Error("CLERK_SECRET_KEY is missing from NIL_ENV_FILE.");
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
  const token = await clerk.signInTokens.createSignInToken({
    userId: user.id,
    expiresInSeconds: 600,
  });
  if (!token.token) throw new Error(`Sign-in token was not issued for ${label}`);
  return token.token;
}

async function prepare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const hide = () => {
      document.querySelectorAll("nextjs-portal").forEach((node) => node.remove());
    };
    new MutationObserver(hide).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });
}

async function signIn(page: Page, label: string, orgName?: string, role?: string): Promise<void> {
  let lastState = "";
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
      lastState = "";
      break;
    } catch (error) {
      lastState = await page.evaluate(() => {
        const clerk = (window as unknown as { Clerk?: { loaded?: boolean; user?: unknown } }).Clerk;
        return JSON.stringify({
          path: location.pathname,
          loaded: Boolean(clerk?.loaded),
          hasUser: Boolean(clerk?.user),
          text: (document.body?.innerText ?? "").replace(/\s+/g, " ").slice(0, 180),
        });
      });
      if (attempt === 1) {
        throw new Error(`Sign-in did not finish for ${label}: ${lastState}`, { cause: error });
      }
    }
  }
  if (!orgName) {
    await page.goto("/select-organization", { waitUntil: "domcontentloaded", timeout: 120_000 });
    return;
  }
  await page.goto("/select-organization", { waitUntil: "domcontentloaded", timeout: 120_000 });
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
  const page = await context.newPage();
  await prepare(page);
  page.setDefaultTimeout(90_000);
  page.setDefaultNavigationTimeout(120_000);
  try {
    await signIn(page, label, orgName, role);
    await run(page);
  } finally {
    await context.close();
  }
}

test.describe.configure({ mode: "serial" });

test("authenticated organization, athlete, guardian, and reviewer journey", async ({ browser }) => {
  test.setTimeout(900_000);
  const notePath = path.join(os.tmpdir(), "nil-fictional-appearance-note.txt");
  const invalidPath = path.join(os.tmpdir(), "nil-rejected-note.exe");
  const outagePath = path.join(os.tmpdir(), "nil-outage-note.txt");
  fs.writeFileSync(invalidPath, "not a document");
  fs.writeFileSync(outagePath, "This upload must fail closed.");

  if (!process.env.GATE_B_FROM) {
  await asActor(browser, "QA ATHLETE 1", ORG_A_NAME, "ATHLETE", async () => {});
  await asActor(browser, "QA REVIEWER 1", ORG_A_NAME, "REVIEWER", async () => {});
  await asActor(browser, "QA VIEWER 1", undefined, undefined, async (page) => {
    await expect(page.getByRole("heading", { name: "Welcome to NIL Base" })).toBeVisible();
    await expect(page.getByText("not a member of any organization")).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });

  await asActor(browser, "QA OWNER 1", ORG_A_NAME, "OWNER", async (page) => {
    await page.goto(ATHLETE_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByText("Apr 12, 2010")).toBeVisible();
    if ((await page.getByText("Login linked.").count()) === 0) {
      await page.locator("#portal-email").fill(roster["QA ATHLETE 1"] ?? "");
      await page.getByRole("button", { name: "Link athlete portal" }).click();
      await page.waitForURL(/\/dashboard\/athletes\//);
    }
    await expect(page).not.toHaveURL(/formError/);

    if ((await page.getByText("Login linked.").count()) === 0) {
      await page.getByText("+ Add guardian").click();
      await page.locator("#guardian-name").fill("QA Guardian 1");
      await page.locator("#guardian-relationship").fill("Parent");
      await page.locator("#guardian-email").fill(roster["QA VIEWER 1"] ?? "");
      await page.getByRole("button", { name: "Add guardian" }).click();
      await expect(page.getByText("Login linked.")).toBeVisible();
      await page.getByRole("button", { name: "Save access" }).click();
    }
    await expect(page.getByText("Could not save guardian access.")).toHaveCount(0);
    await expect(page.getByText("Apr 12, 2010")).toBeVisible();
  });

  await asActor(browser, "QA ATHLETE 1", ORG_A_NAME, "ATHLETE", async (page) => {
    await page.goto(PORTAL_URL, { waitUntil: "commit", timeout: 180_000 });
    await expect(page.getByRole("heading", { name: "Casey Lane" })).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toBeVisible();
  });

  await asActor(browser, "QA VIEWER 1", undefined, undefined, async (page) => {
    await page.goto(GUARDIAN_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByRole("heading", { name: "Guardian view for Casey" })).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toBeVisible();
    await page.goto(ATHLETE_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByRole("heading", { name: "Casey Lane" })).toHaveCount(0);
  });

  await asActor(browser, "QA ATHLETE 2", undefined, undefined, async (page) => {
    await page.goto(GUARDIAN_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByText("This guardian login is not linked to the athlete.")).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });

  await asActor(browser, "QA OWNER 2", ORG_B_NAME, "OWNER", async (page) => {
    const response = await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });

  await asActor(browser, "QA ADVISOR 1", ORG_A_NAME, "ADVISOR", async (page) => {
    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    const moveToReview = page.getByRole("button", { name: "Move to In Review" });
    if (await moveToReview.count()) await moveToReview.click();
    await expect(page.getByText("Current status: In Review")).toBeVisible();
  });
  }

  if (process.env.GATE_B_FROM !== "upload") {
  await asActor(browser, "QA REVIEWER 1", ORG_A_NAME, "REVIEWER", async (page) => {
    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByRole("button", { name: "Move to Needs Info" })).toHaveCount(0);
    await page.getByText("Add risk issue").click();
    await page.getByPlaceholder("e.g. MISSING_BUSINESS_PURPOSE").fill("NEED_APPEARANCE_NOTE");
    await page.getByPlaceholder("What should the team do to resolve this issue?").fill(
      "Attach the fictional appearance note before the packet is generated.",
    );
    await page.getByRole("button", { name: "Add issue" }).click();
    await expect(page.getByText("NEED_APPEARANCE_NOTE")).toBeVisible();
  });
  }

  if (process.env.GATE_B_FROM !== "packet") {
  await asActor(browser, "QA ADVISOR 1", ORG_A_NAME, "ADVISOR", async (page) => {
    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByText("NEED_APPEARANCE_NOTE")).toBeVisible();
    if ((await page.getByText("nil-fictional-appearance-note.txt").count()) === 0) {
      const needsInfo = page.getByRole("button", { name: "Move to Needs Info" });
      if (await needsInfo.count()) await needsInfo.click();
      await page.locator("#deal-document").setInputFiles(notePath);
      await page.getByRole("button", { name: "Upload document" }).click();
      await expect(page.getByText("nil-fictional-appearance-note.txt")).toBeVisible({ timeout: 30_000 });
    }
    const backToReview = page.getByRole("button", { name: "Move to In Review" });
    if (await backToReview.count()) await backToReview.click();
    await expect(page.getByText("Current status: In Review")).toBeVisible();
  });

  await asActor(browser, "QA REVIEWER 1", ORG_A_NAME, "REVIEWER", async (page) => {
    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    if ((await page.getByText("RESOLVED", { exact: true }).count()) === 0) {
      await page.getByText("Resolve", { exact: true }).click();
      await page.getByPlaceholder("Describe how this issue was resolved").fill(
        "The fictional appearance note is attached.",
      );
      await page.getByRole("button", { name: "Mark resolved" }).click();
    }
    await expect(page.getByText("RESOLVED", { exact: true })).toBeVisible();
  });
  }

  await asActor(browser, "QA ADVISOR 1", ORG_A_NAME, "ADVISOR", async (page) => {
    await page.goto(`${DEAL_URL}/packet`, { waitUntil: "domcontentloaded", timeout: 120_000 });
    const generate = page.getByRole("button", { name: "Generate packet" });
    if (await generate.count()) await generate.click();
    await expect(page.getByRole("heading", { name: /Version 1/ })).toBeVisible();
    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    const download = page.waitForResponse(
      (response) => response.request().method() === "GET" && response.status() === 200 && response.url().includes("/nil-base-dev/"),
      { timeout: 20_000 },
    );
    await page.getByRole("button", { name: "Download" }).click();
    const stored = await download;
    expect(await stored.text()).toContain("Fictional appearance note");

    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.locator("#deal-document").setInputFiles(invalidPath);
    await page.getByRole("button", { name: "Upload document" }).click();
    await expect(page.getByText("File type not allowed")).toBeVisible();
    await expect(page.getByText("nil-rejected-note.exe")).toHaveCount(0);

    execSync("docker stop nilbase-minio-1", { stdio: "ignore" });
    try {
      await page.locator("#deal-document").setInputFiles(outagePath);
      await page.getByRole("button", { name: "Upload document" }).click();
      await expect(page.getByText("The file was not stored. The deal record was not changed.")).toBeVisible({
        timeout: 20_000,
      });
      await page.reload();
      await expect(page.getByText("nil-outage-note.txt")).toHaveCount(0);
      await expect(page.getByText("nil-fictional-appearance-note.txt")).toBeVisible();
      await expect(page.getByText("Current status:")).toContainText(/In Review|Needs Info/);
    } finally {
      execSync("docker start nilbase-minio-1", { stdio: "ignore" });
    }
  });

  await asActor(browser, "QA ADVISOR 1", ORG_A_NAME, "ADVISOR", async (page) => {
    await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByText("nil-fictional-appearance-note.txt")).toBeVisible();
    await expect(page.getByText("NEED_APPEARANCE_NOTE")).toBeVisible();
    await page.goto(ATHLETE_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByText("Apr 12, 2010")).toBeVisible();
  });

  await asActor(browser, "QA ATHLETE 1", ORG_A_NAME, "ATHLETE", async (page) => {
    await page.goto(PORTAL_URL, { waitUntil: "commit", timeout: 180_000 });
    await expect(page.getByRole("heading", { name: "Casey Lane" })).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toBeVisible();
  });

  await asActor(browser, "QA VIEWER 1", undefined, undefined, async (page) => {
    await page.goto(GUARDIAN_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByRole("heading", { name: "Guardian view for Casey" })).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toBeVisible();
    await page.goto(ATHLETE_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByRole("heading", { name: "Casey Lane" })).toHaveCount(0);
  });

  await asActor(browser, "QA ATHLETE 2", undefined, undefined, async (page) => {
    await page.goto(GUARDIAN_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await expect(page.getByText("This guardian login is not linked to the athlete.")).toBeVisible();
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });

  await asActor(browser, "QA OWNER 2", ORG_B_NAME, "OWNER", async (page) => {
    const response = await page.goto(DEAL_URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Fieldnote camp appearance")).toHaveCount(0);
  });
});
