import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  changeWorkspace,
  chooseTheme,
  contrastRatio,
  fillSignIn,
  getContrastPair,
  nextControlKey,
  openMenu,
  signIn,
  signOut,
  unique,
  watchBrowserErrors,
} from "./support";

const SEEDED = {
  companyName: "Casa Norte Café",
  address: "Calle 1 # 2-3\nLocal 4",
  email: "hola@casa-norte.ng",
  phone: "+000 000 000 0000",
  taxRate: 19,
  taxLabel: "IVA",
  paymentTerms: 30,
  quotePrefix: "QUO-",
  invoicePrefix: "INV-",
};
const FIELDS = [
  "companyName",
  "address",
  "email",
  "phone",
  "taxRate",
  "taxLabel",
  "paymentTerms",
  "quotePrefix",
  "invoicePrefix",
];
const ANA_TOKEN = "Bearer test-access:ana";

// Every test in a project shares one server and one set of settings, so these
// tests run one at a time, and each leaves the settings as it found them.
test.describe.configure({ mode: "serial" });

test.afterEach(async ({ request }) => {
  const response = await request.put("/api/business-settings", {
    headers: { Authorization: ANA_TOKEN },
    data: SEEDED,
  });
  expect(response.ok()).toBe(true);
});

async function openSettings(page: Page, language: "en" | "es" = "en") {
  await openMenu(page, language);
  await page
    .getByRole("menuitem", {
      name:
        language === "es" ? "Configuración del negocio" : "Business settings",
    })
    .click();
  await expect(page.locator("#biz-companyName")).toBeVisible();
}

async function signInToBusinessSettings(
  page: Page,
  options?: { freezeTime?: boolean },
) {
  await signIn(page, "business", "CO", options);
  await openSettings(page);
}

async function fillSettings(page: Page, values: Record<string, string>) {
  for (const [field, value] of Object.entries(values))
    await page.locator(`#biz-${field}`).fill(value);
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save" }).click();
}

async function storedSettings(page: Page) {
  const answer = await page.request.get("/api/business-settings", {
    headers: { Authorization: ANA_TOKEN },
  });
  return (await answer.json()).settings;
}

test("the menu has Business settings in Small Business and not in Personal", async ({
  page,
}) => {
  await signIn(page, "personal");
  await openMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText(["Settings", "Sign out"]);
  await expect(page.getByRole("menuitemradio")).toHaveCount(3);
  await page.keyboard.press("Escape");

  await changeWorkspace(page, "business");
  await openMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText([
    "Settings",
    "Business settings",
    "Sign out",
  ]);
});

test("Business settings opens from the menu with the company, the last change and the people", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signInToBusinessSettings(page);
  await expect(
    page.getByRole("heading", { name: "Business settings" }),
  ).toBeVisible();
  await expect(page.locator("#biz-companyName")).toHaveValue(
    SEEDED.companyName,
  );
  await expect(page.locator("#biz-email")).toHaveValue(SEEDED.email);
  await expect(page.locator("#biz-taxRate")).toHaveValue("19");
  await expect(page.getByText(/^Last changed by .+ on /)).toBeVisible();
  const people = page.getByRole("region", { name: "People" });
  await expect(people.getByRole("listitem")).toContainText(["Ana Test"]);
  await expect(people.getByRole("textbox")).toHaveCount(0);
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: /settings/i }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("changes are saved, survive a reload and are seen by the second person", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  const company = `Test Co ${unique()}`;
  await signInToBusinessSettings(page);
  await fillSettings(page, {
    companyName: company,
    taxRate: "7.5",
    paymentTerms: "45",
    quotePrefix: "Quo-",
    invoicePrefix: "Fac-",
  });
  await save(page);
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(page.getByText(/^Last changed by Ana Test on /)).toBeVisible();

  await page.reload();
  await openSettings(page);
  await expect(page.locator("#biz-companyName")).toHaveValue(company);
  await expect(page.locator("#biz-quotePrefix")).toHaveValue("Quo-");

  await signOut(page);
  await fillSignIn(page, "sam@budgify.ng");
  await page.getByRole("button", { name: "Continue" }).click();
  await openSettings(page);
  await expect(page.locator("#biz-companyName")).toHaveValue(company);
  await expect(page.locator("#biz-taxRate")).toHaveValue("7.5");
  await expect(page.locator("#biz-paymentTerms")).toHaveValue("45");
  await expect(page.locator("#biz-invoicePrefix")).toHaveValue("Fac-");
  await expect(page.getByText(/^Last changed by Ana Test on /)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "People" }).getByRole("listitem"),
  ).toContainText(["Ana Test", "sam@budgify.ng"]);
  expect(errors).toEqual([]);
});

const REFUSED: {
  name: string;
  values: Record<string, string>;
  message: string;
}[] = [
  {
    name: "a tax rate of 150",
    values: { taxRate: "150" },
    message: "Tax rate must be a number from 0 to 100.",
  },
  {
    name: "payment terms of 400",
    values: { paymentTerms: "400" },
    message: "Payment terms must be a whole number of days from 0 to 365.",
  },
  {
    name: "the prefixes INV- and inv-",
    values: { quotePrefix: "INV-", invoicePrefix: "inv-" },
    message: "Quote and invoice prefixes must differ",
  },
  {
    name: "the prefixes INV and INV-",
    values: { quotePrefix: "INV", invoicePrefix: "INV-" },
    message: "Quote and invoice prefixes must differ",
  },
];

for (const refused of REFUSED) {
  test(`${refused.name} is refused with a clear message, and nothing changes`, async ({
    page,
  }) => {
    await signInToBusinessSettings(page);
    await fillSettings(page, { companyName: "Never saved", ...refused.values });
    await save(page);
    await expect(page.getByText(refused.message).first()).toBeVisible();
    await expect(page.getByText("Settings saved.")).toHaveCount(0);
    expect((await storedSettings(page)).companyName).toBe(SEEDED.companyName);
    await page.reload();
    await openSettings(page);
    await expect(page.locator("#biz-companyName")).toHaveValue(
      SEEDED.companyName,
    );
    await expect(page.locator("#biz-taxRate")).toHaveValue("19");
  });
}

test("the API refuses what the page would not have sent", async ({
  request,
}) => {
  const response = await request.put("/api/business-settings", {
    headers: { Authorization: ANA_TOKEN },
    data: {
      ...SEEDED,
      taxRate: 150,
      quotePrefix: "INV-",
      invoicePrefix: "inv-",
    },
  });
  expect(response.status()).toBe(422);
  const fields = (await response.json()).detail.map(
    (problem: { loc: string[] }) => problem.loc.at(-1),
  );
  expect(fields.sort()).toEqual(["invoicePrefix", "taxRate"]);
});

for (const theme of ["Light", "Dark"]) {
  // Firefox crashes when axe's frame.evaluate runs in a parallel test suite (a
  // known instability noted in playwright.config.ts). Axe coverage comes from
  // chromium and webkit; Firefox only checks contrast and visible fields.
  test(`the page passes accessibility checks and shows readable errors in ${theme} mode`, async ({
    page,
    browserName,
  }) => {
    const errors = watchBrowserErrors(page);
    await signIn(page, "business", "CO", { freezeTime: false });
    await chooseTheme(page, theme);
    await openSettings(page);

    for (const field of FIELDS)
      await expect(page.locator(`label[for="biz-${field}"]`)).toBeVisible();
    if (browserName !== "firefox")
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await fillSettings(page, { companyName: " ", taxRate: "150" });
    await save(page);
    await expect(page.locator(".field-error").first()).toBeVisible();
    const [errorInk] = await getContrastPair(page, ".field-error");
    const [, panel] = await getContrastPair(page, ".biz-group");
    expect(contrastRatio(errorInk, panel)).toBeGreaterThanOrEqual(4.5);
    if (browserName !== "firefox")
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the page works with the keyboard alone, from the menu to Save", async ({
  page,
  browserName,
}) => {
  // macOS WebKit does not Tab to buttons, so Save is never reached.
  test.skip(browserName === "webkit" && process.platform === "darwin");
  await signIn(page, "business", "CO");
  await page.getByRole("button", { name: "Account menu" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowUp");
  await expect(
    page.getByRole("menuitem", { name: "Business settings" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#biz-companyName")).toBeVisible();

  const visited: string[] = [];
  const save = page.getByRole("button", { name: "Save" });
  for (let step = 0; step < 60 && !(await save.evaluate(isFocused)); step++) {
    await page.keyboard.press(nextControlKey(browserName));
    visited.push(await page.evaluate(() => document.activeElement?.id ?? ""));
  }
  const fields = visited.filter((id) => id.startsWith("biz-"));
  expect(fields).toEqual([
    "biz-companyName",
    "biz-address",
    "biz-email",
    "biz-phone",
    "biz-taxRate",
    "biz-taxLabel",
    "biz-paymentTerms",
    "biz-quotePrefix",
    "biz-invoicePrefix",
  ]);
  await expect(save).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Settings saved.")).toBeVisible();
});

function isFocused(element: Element): boolean {
  return element === document.activeElement;
}

test("at 320 px the form is one column and nothing overflows", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signInToBusinessSettings(page);
  const name = await page.locator("#biz-companyName").boundingBox();
  const email = await page.locator("#biz-email").boundingBox();
  expect(name!.x).toBe(email!.x);
  expect(email!.y).toBeGreaterThan(name!.y);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(320);
  await openMenu(page);
  const panel = await page.getByRole("menu").boundingBox();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(320);
});

test("the page works in Spanish", async ({ page }) => {
  await signIn(page, "business", "CO");
  await page
    .getByLabel("Idioma")
    .or(page.getByLabel("Language"))
    .selectOption("es");
  await openSettings(page, "es");
  await expect(
    page.getByRole("heading", { name: "Configuración del negocio" }),
  ).toBeVisible();
  await page.locator("#biz-taxRate").fill("150");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(
    page.getByText("La tasa de impuesto debe ser un número de 0 a 100."),
  ).toBeVisible();
});

test("a new Personal sign-in leaves the page for the Dashboard", async ({
  page,
}) => {
  await signInToBusinessSettings(page);
  await changeWorkspace(page, "personal");
  await expect(
    page.getByRole("heading", { name: "Your money, in motion." }),
  ).toBeVisible();
  await expect(page.locator("#biz-companyName")).toHaveCount(0);
  await openMenu(page);
  await expect(
    page.getByRole("menuitem", { name: "Business settings" }),
  ).toHaveCount(0);
});
