import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  accountKey,
  chooseTheme,
  emailFor,
  indicator,
  openMenu,
  preferencesSection,
  signIn,
  signInAgain,
  signInOnly,
  signOut,
  tabKey,
  tokenFor,
  topBar,
  unique,
  watchBrowserErrors,
} from "./support";

const HOME = {
  en: "Your money, in motion.",
  es: "Tu dinero, en movimiento.",
};
const home = (page: Page, language: "en" | "es" = "en") =>
  page.getByRole("heading", { name: HOME[language] });
const continueButton = (page: Page) =>
  page.getByRole("button", { name: /^(Continue|Continuar)$/ });
const newEmail = () => emailFor(`ana.${unique()}`);

/** Makes all the choices on the workspace screen of a new account. */
async function choose(
  page: Page,
  mode: string,
  currency: string,
  language: "en" | "es",
) {
  await page.getByLabel("Workspace").selectOption(mode);
  await page.getByLabel("Currency").selectOption(currency);
  await page.getByLabel("Language").selectOption(language);
  await continueButton(page).click();
  await expect(home(page, language)).toBeVisible();
}

async function expectChoices(
  page: Page,
  name: string,
  currency: string,
  language: "en" | "es",
) {
  const labels =
    language === "en" ? ["Currency", "Language"] : ["Moneda", "Idioma"];
  await expect(home(page, language)).toBeVisible();
  await expect(indicator(page)).toContainText(name);
  await expect(topBar(page, labels[0])).toHaveValue(currency);
  await expect(topBar(page, labels[1])).toHaveValue(language);
  await expect(continueButton(page)).toHaveCount(0);
}

async function openSettings(page: Page) {
  await openMenu(page);
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await expect(preferencesSection(page)).toBeVisible();
}

for (const [mode, name, currency, language] of [
  ["personal", "Personal", "COP", "es"],
  ["business", "Small Business", "USD", "en"],
] as const) {
  test(`${name} choices are restored on a new device`, async ({
    page,
    browser,
  }) => {
    const errors = watchBrowserErrors(page);
    const email = newEmail();
    await signInOnly(page, { email });
    await choose(page, mode, currency, language);
    await signOut(page, language);

    const elsewhere = await (await browser.newContext()).newPage();
    await signInOnly(elsewhere, { email });
    await expectChoices(elsewhere, name, currency, language);
    await elsewhere.context().close();
    expect(errors).toEqual([]);
  });
}

test("two accounts in one browser each get their own", async ({ page }) => {
  const first = newEmail();
  const second = newEmail();
  await signInOnly(page, { email: first });
  await choose(page, "business", "COP", "es");
  await signOut(page, "es");

  await page.getByLabel("Correo").or(page.getByLabel("Email")).fill(second);
  await page.locator("input[type=password]").fill("test-password");
  await page.locator("form button[type=submit]").click();
  // Nothing of the first account's: the screen starts as on a new browser.
  await expect(page.getByLabel("Workspace")).toHaveValue("personal");
  await expect(page.getByLabel("Currency")).toHaveValue("USD");
  await expect(page.getByLabel("Language")).toHaveValue("en");
  await choose(page, "personal", "USD", "en");
  await signOut(page);

  await signInAgain(page, first);
  await expectChoices(page, "Pequeña empresa", "COP", "es");
  await signOut(page, "es");
  await page.locator("input[type=email]").fill(second);
  await page.locator("input[type=password]").fill("test-password");
  await page.locator("form button[type=submit]").click();
  await expectChoices(page, "Personal", "USD", "en");
});

/** Saved data from before this change records no account. */
async function forgetOwner(page: Page) {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("budgify");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("records", "readwrite");
      const store = transaction.objectStore("records");
      const request = store.get("budgify-state");
      request.onsuccess = () => {
        const record = JSON.parse(request.result) as {
          data: Record<string, unknown>;
        };
        delete record.data.preferencesOwner;
        store.put(JSON.stringify(record), "budgify-state");
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  });
}

test("an account with none is prefilled from older data and asked once", async ({
  page,
}) => {
  await signInOnly(page, { email: newEmail() });
  await choose(page, "business", "COP", "en");
  await forgetOwner(page);
  await signOut(page);

  const email = newEmail();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("test-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Workspace")).toHaveValue("business");
  await expect(page.getByLabel("Currency")).toHaveValue("COP");
  await continueButton(page).click();
  await expect(home(page)).toBeVisible();

  await signOut(page);
  await signInAgain(page, email);
  await expectChoices(page, "Small Business", "COP", "en");
});

test("changes in Settings and the top bar survive signing out and in", async ({
  page,
}) => {
  await signIn(page);
  await openSettings(page);
  const section = preferencesSection(page);
  await section.getByLabel("Currency").selectOption("COP");
  await section.getByRole("button", { name: "Save preferences" }).click();
  await expect(topBar(page, "Currency")).toHaveValue("COP");
  await expect(section).toBeVisible();
  await topBar(page, "Language").selectOption("es");
  await expect(topBar(page, "Idioma")).toHaveValue("es");

  await signOut(page, "es");
  await signInAgain(page);
  await expectChoices(page, "Personal", "COP", "es");
});

test("a change on one device applies on the other's reload", async ({
  page,
  browser,
}) => {
  const email = newEmail();
  await signIn(page, "personal", "US", { email });
  const other = await (await browser.newContext()).newPage();
  await signIn(other, "personal", "US", { email });

  await openSettings(page);
  const section = preferencesSection(page);
  await section.getByLabel("Workspace").selectOption("business");
  await section.getByRole("button", { name: "Save preferences" }).click();
  await expect(indicator(page)).toContainText("Small Business");

  await expect(indicator(other)).toContainText("Personal");
  await other.reload();
  await expect(indicator(other)).toContainText("Small Business");
  await other.context().close();
});

test("a failed load says so and offers Retry and Sign out", async ({
  page,
}) => {
  await page.route("**/api/preferences", (route) =>
    route.fulfill({ status: 500, body: "{}" }),
  );
  await signInOnly(page);
  await expect(page.getByRole("alert")).toHaveText(
    "Your preferences could not be loaded",
  );
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(continueButton(page)).toHaveCount(0);
  await page.unroute("**/api/preferences");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(continueButton(page)).toBeVisible();
});

test("a failed save shows an error and nothing as saved", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/preferences", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({ status: 500, body: "{}" })
      : route.continue(),
  );
  await topBar(page, "Currency").selectOption("COP");
  await expect(page.getByRole("alert")).toHaveText(
    "Your preferences could not be saved",
  );
  await expect(topBar(page, "Currency")).toHaveValue("USD");

  await openSettings(page);
  const section = preferencesSection(page);
  await section.getByLabel("Workspace").selectOption("business");
  await section.getByRole("button", { name: "Save preferences" }).click();
  await expect(section.getByRole("alert")).toHaveText(
    "Your preferences could not be saved",
  );
  await expect(section.getByLabel("Workspace")).toHaveValue("business");
  await expect(indicator(page)).toContainText("Personal");
});

test("another person's token or a forged id cannot reach Ana's record", async ({
  page,
  request,
}) => {
  await signIn(page);
  const ana = accountKey(page);
  const sam = { Authorization: tokenFor(accountKey(page, "sam")) };
  const forged = await request.patch("/api/preferences", {
    headers: sam,
    data: {
      workspace: "business",
      currency: "COP",
      language: "es",
      person_id: `test-person-${ana}`,
    },
  });
  expect(forged.status()).toBe(422);
  const read = await request.get(
    `/api/preferences?person_id=test-person-${ana}`,
    { headers: sam },
  );
  expect(await read.json()).toEqual({ preferences: null });
  const own = await request.get("/api/preferences", {
    headers: { Authorization: tokenFor(ana) },
  });
  expect((await own.json()).preferences.workspace).toBe("personal");
  expect((await request.get("/api/preferences")).status()).toBe(401);
});

test("the section works with the keyboard alone", async ({
  page,
  browserName,
}) => {
  const tab = tabKey(browserName);
  await signIn(page);
  await openSettings(page);
  const section = preferencesSection(page);
  await section.getByLabel("Workspace").focus();
  await page.keyboard.press(tab);
  await expect(section.getByLabel("Currency")).toBeFocused();
  // Typing the first letter chooses an option without opening the list.
  await page.keyboard.press("c");
  await page.keyboard.press(tab);
  await expect(section.getByLabel("Language")).toBeFocused();
  await page.keyboard.press(tab);
  await expect(
    section.getByRole("button", { name: "Save preferences" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(topBar(page, "Currency")).toHaveValue("COP");
});

test("the section passes accessibility checks in Light and Dark", async ({
  page,
}) => {
  await signIn(page, "personal", "US", { freezeTime: false });
  await openSettings(page);
  for (const theme of ["Light", "Dark"]) {
    await chooseTheme(page, theme);
    const results = await new AxeBuilder({ page })
      .include(".workspace-preferences")
      .analyze();
    expect(results.violations, theme).toEqual([]);
  }
});

test("the section fits 320 px in Spanish", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page);
  await openSettings(page);
  await topBar(page, "Language").selectOption("es");
  const section = page.locator(".workspace-preferences");
  await expect(section).toContainText("Preferencias del espacio de trabajo");
  const box = (await section.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
