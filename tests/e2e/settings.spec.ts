import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  chooseTheme,
  contrastRatio,
  getContrastPair,
  openMenu,
  nextControlKey,
  signIn,
  signOut,
  watchBrowserErrors,
} from "./support";

// Sam is the person who starts with no settings, and only this file uses Sam.
// The tests change settings on a server shared by the whole file, so they run
// one after another and each starts from the reset state. Time and the time
// zone are fixed so the history times are the same everywhere.
test.describe.configure({ mode: "serial" });
test.use({ timezoneId: "UTC", locale: "en-US" });

const SAM = { email: "sam@budgify.ng" };
const ANA_TOKEN = "Bearer test-access:ana";
const SAM_TOKEN = "Bearer test-access:sam";

test.beforeEach(async ({ request }) => {
  for (const person of ["ana", "sam"])
    await request.post(`/testing/profile/${person}/reset`);
});

async function openSettings(page: Page, language: "en" | "es" = "en") {
  await openMenu(page, language);
  await page
    .getByRole("menuitem", {
      name: language === "es" ? "Configuración" : "Settings",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", {
      name: language === "es" ? "Configuración" : "Settings",
    }),
  ).toBeVisible();
}

const field = (page: Page, label: string) => page.getByLabel(label);
const save = (page: Page) => page.getByRole("button", { name: "Save" });
const historyEntries = (page: Page) => page.locator(".history-entry");
const notice = (page: Page) =>
  page.getByRole("link", { name: "Add your name in Settings" });

async function profileOf(page: Page, token: string) {
  const response = await page.request.get("/api/profile", {
    headers: { Authorization: token },
  });
  return response.json();
}

test("Ana sees her own details, when they were updated and the history", async ({
  page,
}) => {
  await signIn(page);
  await openSettings(page);
  await expect(field(page, "Name")).toHaveValue("Ana Torres");
  await expect(field(page, "Email")).toHaveValue("ana.torres@budgify.ng");
  await expect(field(page, "Phone")).toHaveValue("+57 (000) 000-0000");
  await expect(field(page, "Address")).toHaveValue(
    "Carrera 43A #1-50\nApartamento 301\nMedellín",
  );
  await expect(page.locator(".settings-updated")).toContainText("Nov 2, 2026");
  await expect(historyEntries(page)).toHaveCount(2);
  await expect(historyEntries(page).first()).toContainText("Nov 2, 2026");
  await expect(historyEntries(page).first()).toContainText("Address");
  await expect(historyEntries(page).last()).toContainText("Oct 5, 2026");
  await expect(historyEntries(page).last().getByText("blank")).toHaveCount(4);
  await expect(notice(page)).toHaveCount(0);
});

test("Sam starts blank, sees the notice on every page and lands on the Name field", async ({
  page,
}) => {
  await signIn(page, "personal", "US", SAM);
  for (const hash of ["dashboard", "loans", "income", "calendar", "quest"]) {
    await page.goto(`/#${hash}`);
    await expect(notice(page)).toBeVisible();
  }
  await notice(page).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(field(page, "Name")).toBeFocused();
  for (const label of ["Name", "Address", "Email", "Phone"])
    await expect(field(page, label)).toHaveValue("");
  await expect(page.getByText("Not saved yet")).toBeVisible();
  await expect(page.getByText("No changes yet.")).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test("a missing name, a bad email and a bad phone are refused in text and save nothing", async ({
  page,
}) => {
  await signIn(page, "personal", "US", SAM);
  await openSettings(page);
  await save(page).click();
  await expect(page.getByRole("alert")).toHaveText("Name is required.");
  await expect(field(page, "Name")).toBeFocused();

  await field(page, "Name").fill("Sam Rivera");
  await field(page, "Email").fill("not-an-email");
  await field(page, "Phone").fill("12");
  await save(page).click();
  await expect(page.getByRole("alert")).toHaveText([
    "Email must look like name@example.com.",
    "Phone needs at least 7 digits.",
  ]);
  await expect(field(page, "Email")).toBeFocused();
  expect(await profileOf(page, SAM_TOKEN)).toMatchObject({
    name: "",
    updatedAt: null,
  });

  await field(page, "Email").fill("sam@budgify.ng");
  await field(page, "Phone").fill("555-CALL-NOW");
  await save(page).click();
  await expect(page.getByRole("alert")).toContainText("Phone may only have");
  expect(await profileOf(page, SAM_TOKEN)).toMatchObject({ name: "" });
});

test("saving a name removes the notice, changes the initials and survives a reload", async ({
  page,
}) => {
  await signIn(page, "personal", "US", SAM);
  const avatar = page.getByRole("button", { name: "Account menu" });
  await expect(avatar).toContainText("S");
  await openSettings(page);
  await field(page, "Name").fill("Sam Rivera");
  await save(page).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(page.locator(".settings-updated")).toContainText("Nov 23, 2026");
  await expect(historyEntries(page)).toHaveCount(1);
  await expect(historyEntries(page).first()).toContainText("Sam Rivera");
  await expect(avatar).toContainText("SR");

  await page.goto("/#dashboard");
  await expect(notice(page)).toHaveCount(0);
  await page.reload();
  await expect(avatar).toContainText("SR");
  await openSettings(page);
  await expect(field(page, "Name")).toHaveValue("Sam Rivera");
  await expect(historyEntries(page)).toHaveCount(1);
  await expect(notice(page)).toHaveCount(0);
});

test("saving unchanged values adds no entry, and one edit adds one entry for that field", async ({
  page,
}) => {
  await signIn(page, "personal", "US", SAM);
  await openSettings(page);
  await field(page, "Name").fill("Sam Rivera");
  await save(page).click();
  await expect(historyEntries(page)).toHaveCount(1);

  await save(page).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(historyEntries(page)).toHaveCount(1);

  await field(page, "Phone").fill("+57 300 111 2222");
  await save(page).click();
  await expect(historyEntries(page)).toHaveCount(2);
  const newest = historyEntries(page).first();
  await expect(newest).toContainText("Phone");
  await expect(newest).toContainText("+57 300 111 2222");
  await expect(newest.getByText("blank")).toHaveCount(1);
  await expect(newest).not.toContainText("Name");
});

test("one person never sees another person's settings or history", async ({
  page,
}) => {
  await signIn(page, "personal", "US", SAM);
  await openSettings(page);
  await field(page, "Name").fill("Sam Rivera");
  await save(page).click();
  await expect(historyEntries(page)).toHaveCount(1);
  await signOut(page);

  await page.getByLabel("Email").fill("ana@budgify.ng");
  await page.getByLabel("Password").fill("test-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await openSettings(page);
  await expect(field(page, "Name")).toHaveValue("Ana Torres");
  await expect(historyEntries(page)).toHaveCount(2);
  await expect(page.locator("body")).not.toContainText("Sam Rivera");

  const sams = await profileOf(page, SAM_TOKEN);
  expect(sams.name).toBe("Sam Rivera");
  const history = await page.request.get("/api/profile/history", {
    headers: { Authorization: SAM_TOKEN },
  });
  expect(JSON.stringify(await history.json())).not.toContain("Ana Torres");
  expect((await profileOf(page, ANA_TOKEN)).name).toBe("Ana Torres");
  const signedOut = await page.request.get("/api/profile");
  expect(signedOut.status()).toBe(401);
});

test("Settings work in Small Business and in Spanish", async ({ page }) => {
  await signIn(page, "business", "CO", SAM);
  await openSettings(page);
  await field(page, "Name").fill("Sam Rivera");
  await save(page).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.getByLabel("Language").selectOption("es");
  await expect(
    page.getByRole("heading", { name: "Configuración" }),
  ).toBeVisible();
  await expect(page.getByText("Última actualización:")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historial" })).toBeVisible();
  await field(page, "Nombre").fill("");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("alert")).toHaveText("El nombre es obligatorio.");
  await openSettings(page, "es");
});

test("the page is accessible, readable and quiet in both themes", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signIn(page, "personal", "US", { freezeTime: false });
  await openSettings(page);
  for (const theme of ["Light", "Dark"]) {
    await chooseTheme(page, theme);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations, `${theme} settings page`).toEqual([]);

    const button = save(page);
    const [ink, background] = await getContrastPair(page, ".settings-save");
    // The theme's own Sea Green, brighter in Dark, as the initials circle uses.
    expect(background).toBe(
      theme === "Light" ? "rgb(6, 214, 160)" : "rgb(69, 230, 187)",
    );
    expect(ink).toBe(theme === "Light" ? "rgb(7, 59, 76)" : "rgb(4, 35, 46)");
    expect(contrastRatio(ink, background)).toBeGreaterThanOrEqual(4.5);
    await expect(button).toBeVisible();

    for (const selector of ["#settings-email", "#settings-phone"])
      await expect(page.locator(selector)).toHaveCSS(
        "font-family",
        /JetBrains Mono/,
      );
    const panel = page.locator(".settings-form");
    await expect(panel).toHaveCSS("box-shadow", /rgba?\(/);
    expect(
      await panel.evaluate((el) => getComputedStyle(el).borderTopWidth),
    ).toBe("0px");
  }
  expect(errors).toEqual([]);
});

test("the whole flow works with the keyboard alone", async ({
  page,
  browserName,
}) => {
  // macOS WebKit does not Tab to buttons, so Save is never reached.
  test.skip(browserName === "webkit" && process.platform === "darwin");
  await signIn(page, "personal", "US", SAM);
  await page.getByRole("button", { name: "Account menu" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(
    page.getByRole("menuitem", { name: "Settings", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field(page, "Name")).toBeFocused();
  await page.keyboard.type("Sam Rivera");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Calle 1\nMedellín");
  await page.keyboard.press("Tab");
  await page.keyboard.type("sam.rivera@budgify.ng");
  await page.keyboard.press("Tab");
  await page.keyboard.type("+57 300 000 0000");
  await page.keyboard.press(nextControlKey(browserName));
  await expect(save(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(historyEntries(page).first()).toContainText(
    "sam.rivera@budgify.ng",
  );
});
