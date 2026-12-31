// Personal records on the account: across devices, and copied from a device.
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type Page,
  type Response,
} from "@playwright/test";
import { readFile } from "node:fs/promises";
import { translate } from "../../shared/i18n";
import {
  earlierSamples,
  OWN_LOAN,
  usedDevice,
} from "../fixtures/device-records";
import {
  accountKey,
  chooseTheme,
  deviceStorage,
  emailFor,
  fillLoanForm,
  openMenu,
  seedDeviceRecords,
  signIn,
  signInOnly,
  tabKey,
  tokenFor,
  topBar,
  unique,
} from "./support";

const home = (page: Page) =>
  page.getByRole("heading", { name: "Your money, in motion." });
const offer = (page: Page) =>
  page.getByRole("dialog", { name: "Copy your records to your account" });
const section = (page: Page) =>
  page.getByRole("heading", { name: "Records on this browser" });
const copyButton = (page: Page) =>
  page.getByRole("button", { name: "Copy to my account" });
const row = (page: Page, text: string) =>
  page.getByRole("row").filter({ hasText: text });

async function openLoans(page: Page) {
  await page.getByRole("link", { name: "Loans & Installments" }).click();
  await expect(
    page.getByRole("heading", { name: "Loans & Installments" }),
  ).toBeVisible();
}

async function addLoan(page: Page, name: string) {
  await openLoans(page);
  await page.getByRole("button", { name: "Add loan" }).click();
  await fillLoanForm(page, name);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(row(page, name)).toBeVisible();
}

/** Another device: its own browser storage, signed in to this account. */
async function otherDevice(browser: Browser, email: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, "personal", "US", { email });
  return { context, page };
}

async function scheduleCsv(page: Page) {
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download amortization CSV" }).click();
  return readFile(await (await downloading).path(), "utf8");
}

const isReset = (response: Response) =>
  response.url().endsWith("/api/personal/reset");

async function reset(page: Page) {
  page.once("dialog", (dialog) => dialog.accept());
  const answered = page.waitForResponse(isReset);
  await page.getByRole("button", { name: "Reset sample data" }).click();
  await answered;
}

test("a loan is the same on another device, then edited, settled and deleted", async ({
  page,
  browser,
}) => {
  const email = emailFor(accountKey(page));
  const name = `Shared ${unique()}`;
  await signIn(page);
  const other = await otherDevice(browser, email);
  await addLoan(page, name);

  await other.page.reload();
  await openLoans(other.page);
  await expect(row(other.page, name)).toBeVisible();
  expect(await row(other.page, name).innerText()).toBe(
    await row(page, name).innerText(),
  );
  expect(await scheduleCsv(other.page)).toBe(await scheduleCsv(page));

  await openLoans(other.page);
  await row(other.page, name).getByRole("button", { name: "Edit" }).click();
  await other.page.getByLabel("Loan name").fill(`${name} edited`);
  await other.page.getByRole("button", { name: "Save" }).click();
  await expect(row(other.page, `${name} edited`)).toBeVisible();
  await page.reload();
  await openLoans(page);
  await expect(row(page, `${name} edited`)).toBeVisible();

  await page.getByRole("link", { name: "Payment Calendar" }).click();
  const unpaid = row(page, `${name} edited`).getByRole("button", {
    name: "Mark paid in full",
  });
  await expect(unpaid).toHaveCount(3);
  page.on("dialog", (dialog) => dialog.accept());
  await unpaid.first().click();
  await expect(unpaid).toHaveCount(2);
  await other.page.reload();
  await other.page.getByRole("link", { name: "Payment Calendar" }).click();
  await expect(
    row(other.page, `${name} edited`).getByRole("button", {
      name: "Mark paid in full",
    }),
  ).toHaveCount(2);

  other.page.on("dialog", (dialog) => dialog.accept());
  await openLoans(other.page);
  await row(other.page, `${name} edited`)
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(row(other.page, name)).toHaveCount(0);
  await page.reload();
  await openLoans(page);
  await expect(row(page, "Grocery installment")).toBeVisible();
  await expect(row(page, name)).toHaveCount(0);
  await other.context.close();
});

test("another account sees none of it: screen, search or direct requests", async ({
  page,
  browser,
}) => {
  const name = `Private ${unique()}`;
  await signIn(page);
  await addLoan(page, name);
  const owner = { Authorization: tokenFor(accountKey(page)) };
  const saved = (await (
    await page.request.get("/api/personal", { headers: owner })
  ).json()) as { loans: { id: string; name: string }[] };
  const loan = saved.loans.find((item) => item.name === name)!;

  const context = await browser.newContext();
  const second = await context.newPage();
  await signIn(second, "personal", "US", { person: "sam" });
  await openLoans(second);
  await expect(row(second, "Grocery installment")).toBeVisible();
  await expect(row(second, name)).toHaveCount(0);
  await second
    .getByRole("combobox", { name: "Search loans and income" })
    .fill(name);
  await expect(second.getByText("No loans or income match.")).toBeVisible();

  const headers = { Authorization: tokenFor(accountKey(second, "sam")) };
  const theirs = await second.request.get("/api/personal", { headers });
  expect(await theirs.text()).not.toContain(name);
  const found = await second.request.get(`/api/personal/search?q=${name}`, {
    headers,
  });
  expect(await found.json()).toEqual([]);
  const address = `/api/personal/loans/${loan.id}`;
  const terms = {
    name: "Taken",
    principalMinor: 9000,
    termMonths: 3,
    rate: 0,
    rateBasis: "apr",
    interestType: "simple",
    penaltyRateAnnual: 0,
    firstDueDate: "2026-12-15",
  };
  expect(
    (await second.request.put(address, { headers, data: terms })).status(),
  ).toBe(404);
  expect((await second.request.delete(address, { headers })).status()).toBe(
    404,
  );
  await page.reload();
  await openLoans(page);
  await expect(row(page, name)).toBeVisible();
  await context.close();
});

test("two devices with earlier records each copy theirs, once", async ({
  page,
  browser,
}) => {
  const email = emailFor(accountKey(page));
  await signIn(page);
  const other = await otherDevice(browser, email);
  const bike = usedDevice();
  bike.loans = [{ ...OWN_LOAN, id: "bike-loan", name: "Delivery bike" }];
  bike.payments = [];
  bike.income = [];

  await seedDeviceRecords(page, usedDevice());
  await expect(offer(page)).toContainText("1 loan and 1 income entry");
  await expect(offer(page)).toContainText(email);
  await copyButton(page).click();
  await expect(offer(page)).toBeHidden();
  await seedDeviceRecords(other.page, bike);
  await expect(offer(other.page)).toContainText("1 loan and 0 income entries");
  await copyButton(other.page).click();
  await expect(offer(other.page)).toBeHidden();

  for (const device of [page, other.page]) {
    await device.reload();
    await openLoans(device);
    await expect(row(device, OWN_LOAN.name)).toHaveCount(1);
    await expect(row(device, "Delivery bike")).toHaveCount(1);
    await expect(row(device, "Grocery installment")).toHaveCount(1);
    await expect(offer(device)).toHaveCount(0);
  }
  await other.context.close();
});

test("a copy whose answer is lost is retried without adding twice", async ({
  page,
}) => {
  await signIn(page);
  await seedDeviceRecords(page, usedDevice());
  await page.route("**/api/personal/copies", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await copyButton(page).click();
  await expect(offer(page).getByRole("alert")).toContainText(
    "Your records could not be copied",
  );
  expect(await deviceStorage(page)).toContain(OWN_LOAN.name);

  await page.unroute("**/api/personal/copies");
  await page.reload();
  await copyButton(page).click();
  await expect(offer(page)).toBeHidden();
  await openLoans(page);
  await expect(row(page, OWN_LOAN.name)).toHaveCount(1);
});

test("after Not now the records stay on the device until copied from Settings", async ({
  page,
}) => {
  await signIn(page);
  await seedDeviceRecords(page, usedDevice());
  await offer(page).getByRole("button", { name: "Not now" }).click();
  await expect(offer(page)).toBeHidden();
  await page.reload();
  await expect(home(page)).toBeVisible();
  await expect(offer(page)).toHaveCount(0);
  expect(await deviceStorage(page)).toContain(OWN_LOAN.name);

  await page.goto("/#settings");
  await expect(section(page)).toBeVisible();
  await copyButton(page).click();
  await expect(section(page)).toHaveCount(0);
  expect(await deviceStorage(page)).not.toContain(OWN_LOAN.name);
  await openLoans(page);
  await expect(row(page, OWN_LOAN.name)).toHaveCount(1);
});

test("untouched samples from an earlier version give no offer", async ({
  page,
}) => {
  await signIn(page);
  await seedDeviceRecords(page, earlierSamples());
  await expect(home(page)).toBeVisible();
  await page.goto("/#settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect
    .poll(() => deviceStorage(page))
    .not.toContain("personal-grocery");
  await expect(section(page)).toHaveCount(0);
  await expect(offer(page)).toHaveCount(0);
});

test("Reset on one device shows on the other", async ({ page, browser }) => {
  const name = `Before reset ${unique()}`;
  await signIn(page);
  await addLoan(page, name);
  const other = await otherDevice(browser, emailFor(accountKey(page)));
  await openLoans(other.page);
  await expect(row(other.page, name)).toBeVisible();

  await reset(page);
  await other.page.reload();
  await openLoans(other.page);
  await expect(row(other.page, "Grocery installment")).toBeVisible();
  await expect(row(other.page, name)).toHaveCount(0);
  await other.context.close();
});

test("records that cannot be loaded say so and can be tried again", async ({
  page,
}) => {
  await page.route("**/api/personal", (route) => route.abort());
  await signInOnly(page);
  await page.getByLabel("Region").selectOption("US");
  await page.getByLabel("Workspace").selectOption("personal");
  await page.getByRole("button", { name: "Continue" }).click();
  const failure = page
    .getByRole("alert")
    .filter({ hasText: "Your records could not be loaded" });
  await expect(failure).toBeVisible();
  await expect(home(page)).toHaveCount(0);

  await page.unroute("**/api/personal");
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(home(page)).toBeVisible();
});

test("a loan that cannot be saved is reported and not kept", async ({
  page,
}) => {
  const name = `Unsaved ${unique()}`;
  await signIn(page);
  await openLoans(page);
  await page.route("**/api/personal/loans", (route) => route.abort());
  await page.getByRole("button", { name: "Add loan" }).click();
  await fillLoanForm(page, name);
  await page.getByRole("button", { name: "Save" }).click();
  // The message is on the page behind the form, which stays open.
  await expect(page.getByText("Your change could not be saved")).toBeVisible();
  await expect(page.getByLabel("Loan name")).toHaveValue(name);

  await page.unroute("**/api/personal/loans");
  await page.reload();
  await openLoans(page);
  await expect(row(page, "Grocery installment")).toBeVisible();
  await expect(row(page, name)).toHaveCount(0);
});

test("the offer and the Settings section work by keyboard", async ({
  page,
  browserName,
}) => {
  const tab = tabKey(browserName);
  await signIn(page);
  await seedDeviceRecords(page, usedDevice());
  await expect(offer(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(offer(page)).toBeHidden();

  await page.goto("/#settings");
  await expect(section(page)).toBeVisible();
  for (let presses = 0; presses < 60; presses += 1) {
    await page.keyboard.press(tab);
    if (await copyButton(page).evaluate((el) => el === document.activeElement))
      break;
  }
  await expect(copyButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(section(page)).toHaveCount(0);
});

for (const theme of ["Light", "Dark"]) {
  test(`the offer and section pass accessibility checks (${theme})`, async ({
    page,
  }) => {
    await signIn(page, "personal", "US", { freezeTime: false });
    await chooseTheme(page, theme);
    await seedDeviceRecords(page, usedDevice());
    await expect(offer(page)).toBeVisible();
    const dialog = await new AxeBuilder({ page }).analyze();
    expect(dialog.violations, "offer").toEqual([]);
    await offer(page).getByRole("button", { name: "Not now" }).click();
    await openMenu(page);
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    await expect(section(page)).toBeVisible();
    const settings = await new AxeBuilder({ page }).analyze();
    expect(settings.violations, "settings").toEqual([]);
  });
}

for (const height of [667, 600]) {
  test(`the offer and section fit a 375 by ${height} screen in Spanish with pesos`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height });
    await signIn(page, "personal", "CO");
    await topBar(page, "Language").selectOption("es");
    await expect(topBar(page, "Idioma")).toBeEnabled();
    await seedDeviceRecords(page, usedDevice("COP"));

    const dialog = page.getByRole("dialog", {
      name: translate("es", "copy.title"),
    });
    await expect(dialog).toBeInViewport({ ratio: 1 });
    const confirm = dialog.getByRole("button", {
      name: translate("es", "copy.confirm"),
    });
    await expect(confirm).toBeInViewport({ ratio: 1 });
    const width = () =>
      page.evaluate(() => document.documentElement.scrollWidth);
    expect(await width(), "offer").toBeLessThanOrEqual(375);

    await dialog
      .getByRole("button", { name: translate("es", "copy.later") })
      .click();
    await page.goto("/#settings");
    await expect(
      page.getByRole("button", { name: translate("es", "copy.confirm") }),
    ).toBeVisible();
    expect(await width(), "settings").toBeLessThanOrEqual(375);
  });
}
