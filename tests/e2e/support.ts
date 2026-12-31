import { expect, type BrowserContext, type Page } from "@playwright/test";
import type { Workspace } from "../../shared/domain/types";

export const TEST_EMAIL = "ana@budgify.ng";
export const TEST_PASSWORD = "test-password";

export function watchBrowserErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

/** A short suffix, so tests sharing a project's server never collide on names. */
export function unique(): string {
  return Math.random().toString(36).slice(2, 8);
}

export type TestPerson = "ana" | "sam";

const suffixes = new WeakMap<BrowserContext, string>();

/**
 * The test server's account for this browser context. Saved choices belong to
 * an account, so no two tests may share one.
 */
export function accountKey(page: Page, person: TestPerson = "ana"): string {
  const context = page.context();
  const suffix = suffixes.get(context) ?? unique();
  suffixes.set(context, suffix);
  return `${person}.${suffix}`;
}

export const emailFor = (key: string) => `${key}@budgify.ng`;
export const tokenFor = (key: string) => `Bearer test-access:${key}`;

export async function fillSignIn(
  page: Page,
  email = emailFor(accountKey(page)),
  password = TEST_PASSWORD,
) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/**
 * Signs in and nothing more. Time is frozen at the test server's date; axe's
 * own timers stall under a frozen clock, so accessibility tests pass
 * `{ freezeTime: false }`.
 */
export interface SignInOptions {
  freezeTime?: boolean;
  /** One of the test server's people. Ana is the default. */
  person?: TestPerson;
  /** A particular account, to share one between browser contexts. */
  email?: string;
}

export async function signInOnly(
  page: Page,
  { freezeTime = true, person = "ana", email }: SignInOptions = {},
) {
  if (freezeTime)
    await page.clock.install({ time: new Date("2026-11-23T12:00:00.000Z") });
  await page.goto("/");
  await fillSignIn(page, email ?? emailFor(accountKey(page, person)));
}

/**
 * Signs in and, for an account with nothing saved, makes the choices. A saved
 * account opens as it is, whatever `mode` and `region` say.
 */
export async function signIn(
  page: Page,
  mode = "personal",
  region = "US",
  options?: SignInOptions,
) {
  await signInOnly(page, options);
  const home = page.getByRole("heading", { name: "Your money, in motion." });
  const setup = page.getByRole("button", { name: "Continue" });
  await expect(home.or(setup)).toBeVisible();
  if (await setup.isVisible()) {
    const regionField = page.getByLabel("Region");
    if (await regionField.isVisible()) await regionField.selectOption(region);
    await page.getByLabel("Workspace").selectOption(mode);
    await setup.click();
  }
  await expect(home).toBeVisible();
}

const MENU = {
  en: { button: "Account menu", signOut: "Sign out" },
  es: { button: "Menú de la cuenta", signOut: "Cerrar sesión" },
};

/** Opens the user menu, unless it is already open. */
export async function openMenu(page: Page, language: "en" | "es" = "en") {
  const menu = page.getByRole("menu");
  if (!(await menu.isVisible()))
    await page.getByRole("button", { name: MENU[language].button }).click();
  await expect(menu).toBeVisible();
}

export async function chooseTheme(
  page: Page,
  name: string,
  language: "en" | "es" = "en",
) {
  await openMenu(page, language);
  await page.getByRole("menuitemradio", { name }).click();
  await page.keyboard.press("Escape");
}

export async function signOut(page: Page, language: "en" | "es" = "en") {
  await openMenu(page, language);
  await page.getByRole("menuitem", { name: MENU[language].signOut }).click();
}

export async function fillLoanForm(page: Page, name: string, principal = "90") {
  await page.locator("#loan-name").fill(name);
  await page.locator("#loan-principal").fill(principal);
  await page.locator("#loan-term").fill("3");
  await page.locator("#loan-rate").fill("0");
  await page.locator("#loan-first-due-date").fill("2026-12-15");
}

export function contrastRatio(foreground: string, background: string): number {
  function luminance(color: string): number {
    const channels = color
      .match(/\d+(?:\.\d+)?/g)
      ?.slice(0, 3)
      .map(Number);
    if (!channels || channels.length !== 3)
      throw new Error(`Unexpected computed color: ${color}`);
    const [red, green, blue] = channels.map((channel) => {
      const value = channel / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export async function getContrastPair(
  page: Page,
  selector: string,
): Promise<[string, string]> {
  return page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.color, style.backgroundColor];
    });
}

export async function getControlBoundaryContrast(
  page: Page,
  control: string,
  surface: string,
): Promise<number> {
  const border = await page
    .locator(control)
    .first()
    .evaluate((element) => {
      const shadow = getComputedStyle(element).boxShadow;
      const color = shadow.match(/rgba?\([^)]+\)/)?.[0];
      if (!color) throw new Error(`Missing control boundary: ${shadow}`);
      return color;
    });
  const background = await page
    .locator(surface)
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  return contrastRatio(border, background);
}

/** Safari on macOS skips buttons and links with Tab; Option+Tab reaches every control. */
export function tabKey(browserName: string): string {
  return browserName === "webkit" && process.platform === "darwin"
    ? "Alt+Tab"
    : "Tab";
}

/** From the sign-in screen back into an account that has saved choices. */
export async function signInAgain(page: Page, email?: string) {
  await fillSignIn(page, email);
  await expect(indicator(page)).toBeVisible();
}

export const indicator = (page: Page) => page.locator(".workspace-indicator");

/** The top bar's own control, apart from the fields on the Settings page. */
export const topBar = (page: Page, name: string) =>
  page.locator(".top-bar").getByRole("combobox", { name });

export const preferencesSection = (page: Page) =>
  page.getByRole("form", { name: "Workspace preferences" });

/** The only way to the other workspace: Workspace preferences in Settings. */
export async function changeWorkspace(
  page: Page,
  mode: "personal" | "business",
) {
  await openMenu(page);
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  const section = preferencesSection(page);
  await section.getByLabel("Workspace").selectOption(mode);
  await section.getByRole("button", { name: "Save preferences" }).click();
  await expect(indicator(page)).toContainText(
    mode === "personal" ? "Personal" : "Small Business",
  );
  await expect(
    page.getByRole("heading", { name: "Your money, in motion." }),
  ).toBeVisible();
}

/**
 * Puts Personal records in this browser as an earlier version saved them, and
 * reloads. The account must already have opened the app here.
 */
export async function seedDeviceRecords(page: Page, personal: Workspace) {
  await page.evaluate(async (records) => {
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
          data: { workspaces: { personal: unknown } };
        };
        record.data.workspaces.personal = records;
        store.put(JSON.stringify(record), "budgify-state");
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  }, personal);
  await page.reload();
}

/** Everything this browser holds in the app's database, as one string. */
export async function deviceStorage(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("budgify");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const records = await new Promise<unknown[]>((resolve, reject) => {
      const request = database
        .transaction("records")
        .objectStore("records")
        .getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return JSON.stringify(records);
  });
}
