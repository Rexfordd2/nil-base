import { expect, test } from "@playwright/test";

test.describe("public interactive demo", () => {
  test("root route opens the simulated demo", async ({ page }) => {
    test.skip(!process.env["PLAYWRIGHT_BASE_URL"], "Runs against the hosted demo only.");
    const response = await page.goto("/");
    expect(response?.status() ?? 500).toBeLessThan(400);
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByRole("status")).toContainText("SIMULATED DEMO — NO REAL DEALS OR OFFICIAL APPROVALS");
  });

  test("walks a fictional deal without an account and keeps the browser session", async ({ page }) => {
    const privateCalls: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("/api/deals") || url.includes("/dashboard") || url.includes("/api/athletes") || url.includes("/api/organizations")) {
        privateCalls.push(url);
      }
    });

    await page.goto("/demo");
    await expect(page.getByRole("status")).toContainText("SIMULATED DEMO — NO REAL DEALS OR OFFICIAL APPROVALS");
    await expect(page.getByRole("button", { name: "California high-school athlete and parent" })).toBeVisible();

    const before = await page.getByTestId("completeness-score").textContent();
    await page.getByLabel("School affiliation").selectOption("none");
    await expect(page.getByTestId("completeness-score")).not.toHaveText(before ?? "");
    await page.getByLabel("School affiliation").selectOption("uses_marks");
    await expect(page.getByTestId("risk-list")).toContainText("School identity");

    await page.getByRole("button", { name: "Parent", exact: true }).click();
    await page.getByRole("tab", { name: "Tasks" }).click();
    await expect(page.getByTestId("role-tasks")).toContainText("Parent or guardian");

    await page.getByRole("button", { name: "Compliance", exact: true }).click();
    await page.getByRole("button", { name: "Request revision" }).click();
    await expect(page.getByTestId("workflow-status")).toHaveText("Needs information");

    await page.getByRole("button", { name: "Athlete", exact: true }).click();
    await page.getByLabel("Response").fill("Photos will not show the school.");
    await page.getByRole("button", { name: "Submit response" }).click();
    await page.getByRole("tab", { name: "Evidence packet" }).click();
    await expect(page.getByTestId("evidence-packet")).toContainText("Photos will not show the school.");
    await page.getByRole("tab", { name: "History" }).click();
    await expect(page.getByTestId("demo-history")).toContainText("Revision response added");

    await page.reload();
    await expect(page.getByLabel("School affiliation")).toHaveValue("uses_marks");
    await expect(page.getByTestId("workflow-status")).toHaveText("Internal review");

    await page.getByRole("button", { name: "Reset demo" }).click();
    await expect(page.getByLabel("School affiliation")).toHaveValue("unknown");
    await expect(page.getByTestId("workflow-status")).toHaveText("Draft");
    expect(privateCalls).toEqual([]);
  });

  test("supports keyboard selection and a phone-sized layout", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/demo");
    const divisionOne = page.getByRole("button", { name: "NCAA Division I athlete" });
    await divisionOne.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("scenario-title")).toContainText("Division I");
    await expect(page.getByTestId("reporting-deadline")).toContainText("2026-11-09");
    const banner = page.getByRole("status");
    await expect(banner).toBeInViewport();
  });

  test("keeps the three fictional scenarios inside the browser", async ({ page }) => {
    const privateCalls: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (/\/api\/(deals|athletes|organizations|payments)|stripe|nilgo/i.test(url)) {
        privateCalls.push(url);
      }
    });

    await page.goto("/demo");
    await page.getByRole("button", { name: "California high-school athlete and parent" }).click();
    await page.getByRole("button", { name: "Parent", exact: true }).click();
    await page.getByLabel("Guardian review").selectOption("requested");
    await page.getByRole("tab", { name: "Tasks" }).click();
    await expect(page.getByTestId("role-tasks")).toContainText("Parent or guardian");
    await expect(page.getByRole("link", { name: /CIF Southern Section/ })).toBeVisible();

    await page.getByRole("button", { name: "NCAA Division I athlete" }).click();
    await page.getByRole("tab", { name: "Deal" }).click();
    await page.getByLabel("Cash compensation").fill("1500");
    await expect(page.getByTestId("reporting-deadline")).toContainText("Weekday estimate");
    await expect(page.getByText("It is not a NIL Go filing")).toBeVisible();
    await page.getByLabel("Cash compensation").fill("not-a-number");
    await expect(page.getByText("a blank amount is not zero")).toBeVisible();
    await expect(page.getByText(/^Missing:/).first()).toBeVisible();

    await page.getByRole("button", { name: "Brand, representative, and compliance" }).click();
    await page.getByRole("tab", { name: "Deal" }).click();
    await page.getByLabel("Business purpose").fill("Promote the fictional shoe. No school marks.");
    await page.getByRole("button", { name: "Compliance", exact: true }).click();
    await page.getByRole("tab", { name: "Tasks" }).click();
    await page.getByRole("button", { name: "Request revision" }).click();
    await page.getByRole("button", { name: "Athlete", exact: true }).click();
    await page.getByLabel("Response").fill("The photo brief excludes the school.");
    await page.getByRole("button", { name: "Submit response" }).click();
    await page.getByRole("tab", { name: "Evidence packet" }).click();
    await expect(page.getByTestId("evidence-packet")).toContainText("The photo brief excludes the school.");
    await page.getByRole("tab", { name: "History" }).click();
    await expect(page.getByTestId("demo-history")).toContainText("Revision response added");
    await page.getByRole("tab", { name: "Payments and tax" }).click();
    await expect(page.getByText("NIL Base is not sending money")).toBeVisible();
    await page.getByRole("button", { name: "Record mock product receipt" }).click();

    await page.reload();
    await expect(page.getByLabel("Business purpose")).toHaveValue("Promote the fictional shoe. No school marks.");
    await page.getByRole("button", { name: "Reset demo" }).click();
    await expect(page.getByLabel("Business purpose")).toHaveValue("Promote notebooks that are sold to the public");
    await expect(page.getByTestId("workflow-status")).toHaveText("Internal review");
    expect(privateCalls).toEqual([]);
  });

  test("hosted preview keeps private routes closed", async ({ page }) => {
    test.skip(!process.env["PLAYWRIGHT_BASE_URL"], "Runs against the hosted preview only.");
    const response = await page.goto("/dashboard");
    expect(response?.status()).toBe(404);
  });
});
