import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  chooseTheme,
  signIn,
  signInAndChoose,
  signOut,
  unique,
  watchBrowserErrors,
  type SignInOptions,
} from "./support";

async function openReport(page: Page, name = "Loans & Income") {
  await page.getByRole("link", { name: /^(Reports|Informes)$/ }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".report-sheet")).toBeVisible();
}

async function signInToReport(
  page: Page,
  mode = "personal",
  options?: SignInOptions,
) {
  await signIn(page, mode, mode === "personal" ? "US" : "CO", options);
  await openReport(page);
}

async function downloadCsv(page: Page, button = "Download Loans & Income CSV") {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).click();
  const path = await (await downloading).path();
  return (await readFile(path, "utf8")).replace(/^\uFEFF/, "").split("\r\n");
}

const figure = (page: Page, label: string) =>
  page
    .locator(".report-figures div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd");

const row = (page: Page, text: string) =>
  page.locator(".report-sheet tbody tr").filter({ hasText: text });

async function stubRate(page: Page) {
  await page.route("https://open.er-api.com/v6/latest/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        result: "success",
        rates: { COP: 4000, USD: 0.00025 },
      }),
    }),
  );
}

test("Personal sample data fills the report, which prints and exports", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signInToReport(page);
  await expect(figure(page, "Monthly obligations")).toHaveText("$940.50 USD");
  await expect(figure(page, "Estimated late interest")).toHaveText("$1.55 USD");
  await expect(figure(page, "Monthly net balance")).toHaveText("$3,859.50 USD");
  await expect(figure(page, "Debt-to-income")).toHaveText("19.6%");
  await expect(row(page, "Grocery installment")).toContainText("Overdue");

  await page.evaluate(() => {
    window.print = () => document.body.setAttribute("data-printed", "yes");
  });
  await page
    .getByRole("button", { name: "Print Loans & Income report" })
    .click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");

  const csv = await downloadCsv(page);
  expect(csv).toContain('"Monthly obligations (USD)","940.50"');
  expect(csv).toContain('"Debt-to-income","19.6%"');
  expect(csv.join("\n")).toContain('"Grocery installment","","Overdue"');
  expect(errors).toEqual([]);
});

test("Small Business sample data shows the company and an overdue loan", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signIn(page, "business", "CO");
  // Other tests may rename the company, so compare with what this page loads.
  const answer = page.waitForResponse("**/api/business-settings");
  await openReport(page);
  const { settings } = await (await answer).json();

  await expect(page.locator(".report-company")).toHaveText(
    settings.companyName,
  );
  await expect(row(page, "Coffee equipment")).toContainText("Overdue");
  await expect(row(page, "Monthly sales")).toBeVisible();
  await expect(row(page, "Panadería seasonal order")).toBeVisible();

  const csv = (await downloadCsv(page)).join("\n");
  expect(csv).toContain(`"Company name","${settings.companyName}"`);
  expect(csv).toContain('"Coffee equipment","","Overdue"');
  expect(csv).toContain('"Monthly sales","","2026-11-23","60000000"');
  expect(csv).toContain('"Panadería seasonal order"');
  expect(errors).toEqual([]);
});

test("a newly saved income entry appears in the report", async ({ page }) => {
  const source = `Report income ${unique()}`;
  await signIn(page, "business", "CO");
  await page.getByRole("link", { name: "Income & Balance" }).click();
  await page.getByRole("button", { name: "Add income" }).click();
  await page.locator("#income-source").fill(source);
  await page.locator("#income-amount").fill("1000");
  await page.getByRole("button", { name: "Save" }).click();
  await openReport(page);
  await expect(row(page, source)).toBeVisible();
});

test("the display currency changes the preview and CSV, not the records", async ({
  page,
}) => {
  await stubRate(page);
  await signInToReport(page);
  const obligations = figure(page, "Monthly obligations");
  await expect(obligations).toHaveText("$940.50 USD");
  const currency = page.getByRole("combobox", { name: "Currency" });
  await currency.selectOption("COP");
  await expect(obligations).toContainText(/3[.,]762[.,]000/);
  expect(await downloadCsv(page)).toContain(
    '"Monthly obligations (COP)","3762000"',
  );
  await currency.selectOption("USD");
  await expect(obligations).toHaveText("$940.50 USD");
});

test("with no exchange rate the report stays in the base currency", async ({
  page,
}) => {
  await page.route("https://open.er-api.com/**", (route) => route.abort());
  await signInToReport(page);
  await page.getByRole("combobox", { name: "Currency" }).selectOption("COP");
  const sheet = page.locator(".report-sheet");
  await expect(sheet).toContainText("Exchange rate unavailable");
  await expect(figure(page, "Monthly obligations")).toHaveText("$940.50 USD");
  expect(await downloadCsv(page)).toContain(
    '"Monthly obligations (USD)","940.50"',
  );
});

test("Spanish labels leave typed text as entered", async ({ page }) => {
  await signIn(page);
  await page.getByRole("combobox", { name: "Language" }).selectOption("es");
  await openReport(page, "Préstamos e ingresos");
  await expect(
    page.getByRole("heading", { name: "Informe de préstamos e ingresos" }),
  ).toBeVisible();
  await expect(row(page, "Grocery installment")).toContainText("Vencid");
  const csv = await downloadCsv(page, "Descargar CSV de préstamos e ingresos");
  expect(csv).toContain('"Préstamos activos"');
  expect(csv.join("\n")).toContain('"Monthly salary"');
});

test("the sheet is white with Midnight ink in Dark mode and in print", async ({
  page,
}) => {
  await signInToReport(page);
  await chooseTheme(page, "Dark");
  const sheet = page.locator(".report-sheet");
  for (const media of ["screen", "print"] as const) {
    await page.emulateMedia({ media });
    await expect(sheet).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(sheet).toHaveCSS("color", "rgb(7, 59, 76)");
    await expect(sheet.locator("h3").first()).toHaveCSS(
      "color",
      "rgb(7, 59, 76)",
    );
    await expect(sheet.locator("td").first()).toHaveCSS(
      "color",
      "rgb(7, 59, 76)",
    );
  }
  await expect(page.locator(".report-switch")).toBeHidden();
});

test("the report passes accessibility checks in Light and Dark", async ({
  page,
}) => {
  await signInToReport(page, "personal", { freezeTime: false });
  for (const theme of ["Light", "Dark"]) {
    await chooseTheme(page, theme);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, theme).toEqual([]);
  }
});

test("the report fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  for (const mode of ["personal", "business"]) {
    if (mode === "personal") await signInToReport(page);
    else {
      await signOut(page);
      // Region is only shown on first setup; subsequent sign-ins skip it.
      await signInAndChoose(page, "business");
      await openReport(page);
      await expect(row(page, "Coffee equipment")).toBeVisible();
    }
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(width, `${mode} widens the page`).toBeLessThanOrEqual(375);
  }
});

test("the header and page language follow the Reports page", async ({
  page,
}) => {
  await signInToReport(page);
  const wordmark = page.locator(".wordmark");
  await expect(wordmark).toContainText("Reports");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("combobox", { name: "Language" }).selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(wordmark).toContainText("Informes");
  await expect(figure(page, "Relación deuda-ingreso")).toHaveText("19,6%");
});

test("a phone leaves out empty report values", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await signInToReport(page);
  const salary = row(page, "Monthly salary");
  await expect(salary.locator('[data-label="Source"]')).toBeVisible();
  await expect(salary.locator('[data-label="Description"]')).toBeHidden();
});
