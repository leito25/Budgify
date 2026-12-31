import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  changeWorkspace,
  chooseTheme,
  indicator,
  signIn,
  signInAgain,
  signOut,
  watchBrowserErrors,
} from "./support";

const HOME = "Your money, in motion.";
const home = (page: Page) => page.getByRole("heading", { name: HOME });
const currency = (page: Page) =>
  page.getByRole("combobox", { name: "Currency" });
const reset = (page: Page) =>
  page.getByRole("button", { name: "Reset sample data" });

for (const [mode, name] of [
  ["personal", "Personal"],
  ["business", "Small Business"],
]) {
  test(`${name} has no switcher and survives a reload`, async ({ page }) => {
    const errors = watchBrowserErrors(page);
    await signIn(page, mode);
    for (const attempt of ["after choosing", "after a reload"]) {
      await expect(indicator(page), attempt).toContainText(name);
      await expect(
        page.getByRole("combobox", { name: "Workspace" }),
      ).toHaveCount(0);
      // The app loads the person's settings history on every page load. A reload that cancels
      // that request midway makes WebKit log a console error, which is not an app error.
      await page.waitForLoadState("networkidle");
      await page.reload();
      await expect(home(page)).toBeVisible();
    }
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

test("changing workspace keeps Personal records and the currency", async ({
  page,
}) => {
  await signIn(page);
  await currency(page).selectOption("COP");
  await page.getByRole("link", { name: "Income & Balance" }).click();
  const rows = page.getByRole("row");
  await expect(rows.filter({ hasText: "Monthly salary" })).toBeVisible();
  const before = await rows.count();

  await changeWorkspace(page, "business");
  await expect(currency(page)).toHaveValue("COP");
  await changeWorkspace(page, "personal");

  await expect(currency(page)).toHaveValue("COP");
  await page.getByRole("link", { name: "Income & Balance" }).click();
  await expect(rows).toHaveCount(before);
  await expect(rows.filter({ hasText: "Monthly salary" })).toBeVisible();
});

test("an expired session leads to sign-in and the saved workspace", async ({
  page,
}) => {
  await signIn(page, "business", "CO");
  await page.route("**/api/**", (route) =>
    route.fulfill({ status: 401, body: "{}" }),
  );
  await page.reload();
  await expect(page.getByText("Your session ended.")).toBeVisible();
  await page.unroute("**/api/**");
  await signInAgain(page);
  await expect(indicator(page)).toContainText("Small Business");
});

test("#business-settings in a Personal session lands on the Dashboard", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/#business-settings");
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/#dashboard$/);
  await expect(page.locator("#biz-companyName")).toHaveCount(0);
  await expect(indicator(page)).toContainText("Personal");
});

test("other tabs follow a sign-out and a workspace change", async ({
  page,
  context,
}) => {
  await signIn(page);
  const other = await context.newPage();
  await other.goto("/#income");
  await other.getByRole("button", { name: "Add income" }).click();
  await other.getByLabel("Source").fill("Left open");

  await signOut(page);
  await expect(other.getByLabel("Email")).toBeVisible();
  await signInAgain(page);
  await changeWorkspace(page, "business");
  await expect(indicator(other)).toContainText("Small Business");
  await expect(other.getByLabel("Source")).toHaveCount(0);
  await expect(
    other.getByRole("row").filter({ hasText: "Monthly sales" }),
  ).toBeVisible();

  await changeWorkspace(page, "personal");
  await expect(indicator(other)).toContainText("Personal");
  await expect(
    other.getByRole("row").filter({ hasText: "Monthly salary" }),
  ).toBeVisible();
  await expect(
    other.getByRole("row").filter({ hasText: "Left open" }),
  ).toHaveCount(0);
});

test("Reset stays in Personal, and Small Business has none", async ({
  page,
}) => {
  await signIn(page);
  page.once("dialog", (dialog) => dialog.accept());
  const answered = page.waitForResponse("**/api/personal/reset");
  await reset(page).click();
  await answered;
  await expect(home(page)).toBeVisible();
  await page.reload();
  await expect(indicator(page)).toContainText("Personal");
  await changeWorkspace(page, "business");
  await expect(home(page)).toBeVisible();
  await expect(reset(page)).toHaveCount(0);
});

test("the indicator has enough contrast in every theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await signIn(page, "personal", "US", { freezeTime: false });
  for (const theme of ["Light", "Dark", "System"]) {
    await chooseTheme(page, theme);
    const scan = await new AxeBuilder({ page })
      .include(".workspace-indicator")
      .withRules(["color-contrast"])
      .analyze();
    expect(scan.violations, theme).toEqual([]);
    expect(scan.passes.length, theme).toBeGreaterThan(0);
  }
});

test.describe("on a touch phone", () => {
  test.use({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  // Firefox cannot emulate a screen without hover.
  test.skip(({ browserName }) => browserName === "firefox");

  test("the Spanish indicator and hint fit at 320px", async ({ page }) => {
    await signIn(page, "business", "CO");
    await page.getByRole("combobox", { name: "Language" }).selectOption("es");
    await expect(indicator(page)).toContainText("Pequeña empresa");
    for (const selector of [".workspace-name", ".workspace-hint"]) {
      const text = page.locator(selector);
      const box = (await text.boundingBox())!;
      expect(box.width, selector).toBeGreaterThan(40);
      expect(box.x, selector).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, selector).toBeLessThanOrEqual(320);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });
});
