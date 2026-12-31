// What the Windows app relies on, checked in the web app it bundles.
import { expect, test, type Page } from "@playwright/test";
import { translate, type Language } from "../../shared/i18n";
import {
  fillLoanForm,
  fillSignIn,
  signIn,
  signInOnly,
  topBar,
  unique,
} from "./support";

/** The smallest window, less its frame. */
const SMALLEST_PAGE = { width: 360, height: 560 };

const PERSONAL_PAGES = [
  ["dashboard", "nav.dashboard"],
  ["loans", "nav.loans"],
  ["income", "nav.income"],
  ["calendar", "nav.calendar"],
  ["quest", "nav.quest"],
  ["reports", "reports.title"],
  ["settings", "settings.title"],
] as const;
const BUSINESS_PAGES = [
  ...PERSONAL_PAGES,
  ["business-settings", "menu.businessSettings"],
] as const;

async function openPage(
  page: Page,
  [view, label]: (typeof BUSINESS_PAGES)[number],
  language: Language = "en",
) {
  await page.evaluate((hash) => (window.location.hash = hash), view);
  await expect(page.locator(".wordmark")).toContainText(
    translate(language, label),
  );
  await expect(page.getByText(/(Loading|Cargando).*…/)).toHaveCount(0);
}

async function expectNoSideScroll(page: Page, screen: string) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width, `${screen} widens the page`).toBeLessThanOrEqual(
    SMALLEST_PAGE.width,
  );
}

const notice = (page: Page) => page.locator(".desktop-notice");

test("the web app shows no separate-data notice", async ({ page }) => {
  await signInOnly(page);
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await page.getByLabel("Region").selectOption("US");
  await page.getByLabel("Workspace").selectOption("personal");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Your money, in motion." }),
  ).toBeVisible();
  for (const entry of PERSONAL_PAGES) {
    await openPage(page, entry);
    await expect(notice(page)).toHaveCount(0);
  }
});

test("adding a Personal loan sends no write request to the API", async ({
  page,
}) => {
  await signIn(page);
  const writes: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && request.method() !== "GET")
      writes.push(`${request.method()} ${pathname}`);
  });
  const name = `Desktop ${unique()}`;
  await page.getByRole("link", { name: "Loans & Installments" }).click();
  await page.getByRole("button", { name: "Add loan" }).click();
  await fillLoanForm(page, name);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
  expect(writes).toEqual([]);
});

for (const [mode, pages] of [
  ["personal", PERSONAL_PAGES],
  ["business", BUSINESS_PAGES],
] as const) {
  for (const language of ["en", "es"] as const) {
    test(`no ${mode} page scrolls sideways in the smallest window (${language})`, async ({
      page,
    }) => {
      await page.setViewportSize(SMALLEST_PAGE);
      // Without a rate, Small Business shows pesos: the longest amounts.
      await page.route("https://open.er-api.com/**", (route) => route.abort());
      await page.clock.install({ time: new Date("2026-11-23T12:00:00.000Z") });
      await page.goto("/");
      await expectNoSideScroll(page, "sign-in");
      await fillSignIn(page);
      await expect(
        page.getByRole("button", { name: "Continue" }),
      ).toBeVisible();
      await expectNoSideScroll(page, "workspace screen");
      await page.getByLabel("Region").selectOption("US");
      await page.getByLabel("Workspace").selectOption(mode);
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(
        page.getByRole("heading", { name: "Your money, in motion." }),
      ).toBeVisible();
      if (language === "es") {
        await topBar(page, "Language").selectOption(language);
        await expect(topBar(page, "Idioma")).toBeEnabled();
      }
      for (const entry of pages) {
        await openPage(page, entry, language);
        await expectNoSideScroll(page, entry[0]);
      }
    });
  }
}
