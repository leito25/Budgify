import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  changeWorkspace,
  chooseTheme,
  emailFor,
  signInAgain,
  getControlBoundaryContrast,
  signIn,
  signOut,
  unique,
  watchBrowserErrors,
} from "./support";

// The progress lives in the project's one test server, so these tests run in
// order and build on each other, with one account for the file. Ana does the
// playing and Sam is the second person.
test.describe.configure({ mode: "serial" });

const ANA = { email: emailFor(`ana.${unique()}`) };
const SAM = { email: emailFor(`sam.${unique()}`) };

const CORRECT = ["b", "a", "c", "c", "b", "c", "b", "c", "a", "c"];
const WRONG = "d";

const widget = (page: Page) => page.locator(".mastery-widget");
const options = (page: Page) => page.locator(".mastery-options button");
const feedback = (page: Page) => page.locator(".mastery-card [role=status]");

async function choose(page: Page, letter: string) {
  await options(page).nth("abcd".indexOf(letter)).click();
}

async function openDashboard(page: Page) {
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(widget(page)).toBeVisible();
}

async function openPath(page: Page) {
  await page.getByRole("link", { name: "Money Mastery", exact: true }).click();
  await expect(page.locator(".mastery-path")).toBeVisible();
}

const step = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function expectCount(page: Page, count: number) {
  await expect(page.locator(".mastery-step.completed")).toHaveCount(count);
}

async function playFrom(page: Page, first: number) {
  for (let number = first; number <= 10; number += 1) {
    await expect(page.getByText(`Challenge ${number} of 10`)).toBeVisible();
    await choose(page, CORRECT[number - 1]);
    await expect(feedback(page)).toContainText("Correct.");
    await expectCount(page, number);
    if (number % 2 === 0)
      await expect(
        page.getByText(`Level ${number / 2}, complete`),
      ).toBeVisible();
    if (number < 10)
      await page.getByRole("button", { name: "Next challenge" }).click();
  }
}

test("the Dashboard starts at 0/10 and the button opens challenge 1", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signIn(page, "personal", "US", ANA);
  await expect(widget(page).getByText("0/10").first()).toBeVisible();
  await expect(
    widget(page).getByText("Level 1", { exact: true }),
  ).toBeVisible();
  await widget(page)
    .getByRole("button", { name: "Start the challenges" })
    .click();
  await expect(page.getByText("Challenge 1 of 10")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Money Mastery", level: 1 }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a wrong answer then a right one finishes with no loss", async ({
  page,
}) => {
  await signIn(page, "personal", "US", ANA);
  await openPath(page);
  await choose(page, WRONG);
  await expect(feedback(page)).toContainText("Not correct. Try once more.");
  await expectCount(page, 0);
  await choose(page, CORRECT[0]);
  await expect(feedback(page)).toContainText("Correct.");
  await expect(page.getByRole("heading", { name: "Why" })).toBeVisible();
  await expectCount(page, 1);
});

test("two wrong answers show the answer and let the person continue", async ({
  page,
}) => {
  await signIn(page, "personal", "US", ANA);
  await openPath(page);
  await expect(page.getByText("Challenge 2 of 10")).toBeVisible();
  await choose(page, WRONG);
  await expect(page.getByText("Correct answer")).toHaveCount(0);
  await choose(page, WRONG);
  await expect(feedback(page)).toContainText("right answer is marked");
  await expect(page.getByText("✓ Correct answer")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why" })).toBeVisible();
  await expectCount(page, 2);
  await page.getByRole("button", { name: "Next challenge" }).click();
  await expect(page.getByText("Challenge 3 of 10")).toBeVisible();
});

test("the widget shows the level and opens the path at the current step", async ({
  page,
}) => {
  await signIn(page, "personal", "US", ANA);
  await expect(
    widget(page).getByText("Level 2", { exact: true }),
  ).toBeVisible();
  await expect(widget(page).getByText("2/10")).toBeVisible();
  await widget(page)
    .getByRole("button", { name: "Continue the challenges" })
    .click();
  await expect(step(page, "Challenge 3, next to play")).toHaveAttribute(
    "aria-current",
    "step",
  );
  await expect(page.getByText("Challenge 3 of 10")).toBeVisible();
});

test("a locked step cannot be opened by click or keyboard", async ({
  page,
}) => {
  await signIn(page, "personal", "US", ANA);
  await openPath(page);
  const locked = step(page, "Challenge 5, locked");
  await expect(locked).toHaveAttribute("aria-disabled", "true");
  // Playwright treats aria-disabled as not clickable, so force the click.
  await locked.click({ force: true });
  await locked.press("Enter");
  await locked.press("Space");
  await expect(page.getByText("Challenge 3 of 10")).toBeVisible();
});

test("the keyboard moves through the path and opens a step", async ({
  page,
  browserName,
}) => {
  // Safari on macOS tabs to buttons only with Option held.
  const tab =
    browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab";
  await signIn(page, "personal", "US", ANA);
  await openPath(page);
  await step(page, "Challenge 1, finished").focus();
  for (const name of [
    "Challenge 2, finished",
    "Challenge 3, next to play",
    "Challenge 4, locked",
    "Challenge 5, locked",
  ]) {
    await page.keyboard.press(tab);
    await expect(step(page, name)).toBeFocused();
  }
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Challenge 2 of 10")).toBeVisible();
});

test("the path fits a 320px screen", async ({ page }) => {
  await signIn(page, "personal", "US", ANA);
  await openPath(page);
  await page.setViewportSize({ width: 320, height: 800 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(320);
});

test("progress survives a reload and a new sign-in", async ({ page }) => {
  await signIn(page, "personal", "US", ANA);
  await expect(widget(page).getByText("2/10").first()).toBeVisible();
  await page.reload();
  await expect(widget(page).getByText("2/10").first()).toBeVisible();
  await signOut(page);
  await signInAgain(page, ANA.email);
  await expect(widget(page).getByText("2/10").first()).toBeVisible();
  await expect(
    widget(page).getByRole("button", { name: "Continue the challenges" }),
  ).toBeVisible();
});

test("a second person starts at 0 and does not see Ana's progress", async ({
  page,
}) => {
  await signIn(page, "personal", "US", SAM);
  await expect(widget(page).getByText("0/10").first()).toBeVisible();
  await openPath(page);
  await expect(page.getByText("Challenge 1 of 10")).toBeVisible();
});

test("the same progress shows in Personal and in Small Business", async ({
  page,
}) => {
  await signIn(page, "personal", "US", ANA);
  await expect(widget(page).getByText("2/10").first()).toBeVisible();
  await changeWorkspace(page, "business");
  await expect(widget(page).getByText("2/10").first()).toBeVisible();
  await changeWorkspace(page, "personal");
});

test("the path and the Dashboard widget pass an accessibility scan in Light and Dark", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signIn(page, "personal", "US", { ...ANA, freezeTime: false });
  for (const theme of ["Light", "Dark"]) {
    await chooseTheme(page, theme);
    await openDashboard(page);
    const dashboard = await new AxeBuilder({ page })
      .include(".mastery-widget")
      .analyze();
    expect(dashboard.violations).toEqual([]);
    await openPath(page);
    const path = await new AxeBuilder({ page })
      .include(".mastery-panel")
      .analyze();
    expect(path.violations).toEqual([]);
    for (const state of ["completed", "current", "locked"]) {
      const contrast = await getControlBoundaryContrast(
        page,
        `.mastery-step.${state}`,
        ".mastery-panel",
      );
      expect(contrast, `${theme} ${state} ring`).toBeGreaterThanOrEqual(3);
    }
  }
  expect(errors).toEqual([]);
});

test("the page says so when the server fails, and shows nothing as saved", async ({
  page,
}) => {
  await signIn(page, "personal", "US", ANA);
  await openPath(page);
  await expect(page.getByText("Challenge 3 of 10")).toBeVisible();
  await page.route("**/api/challenges/3/answer", (route) => route.abort());
  await choose(page, CORRECT[2]);
  await expect(page.getByRole("alert")).toContainText(
    "Could not reach the server",
  );
  await expectCount(page, 2);
  await page.unroute("**/api/challenges/3/answer");
  await page.route("**/api/challenges/3/answer", (route) =>
    route.fulfill({ status: 500, body: "{}" }),
  );
  await choose(page, CORRECT[2]);
  await expect(page.getByRole("alert")).toContainText("could not be saved");
  await expectCount(page, 2);
});

test("all ten challenges can be played in order", async ({ page }) => {
  const errors = watchBrowserErrors(page);
  await signIn(page, "personal", "US", ANA);
  await widget(page)
    .getByRole("button", { name: "Continue the challenges" })
    .click();
  await playFrom(page, 3);
  await openDashboard(page);
  await expect(widget(page).getByText("10/10").first()).toBeVisible();
  await expect(widget(page).getByText("Level 5, complete")).toBeVisible();
  await expect(
    widget(page).getByRole("button", { name: "Review the challenges" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the page works in Spanish", async ({ page }) => {
  await signIn(page, "personal", "US", ANA);
  await page.getByRole("combobox", { name: "Language" }).selectOption("es");
  await expect(
    widget(page).getByRole("button", { name: "Repasar los retos" }),
  ).toBeVisible();
  await widget(page).getByRole("button", { name: "Repasar los retos" }).click();
  await expect(page.getByText("Reto 1 de 10")).toBeVisible();
  await expect(page.getByText("Nivel 5, completado")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Nivel 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Tienes un saldo de USD 2.000/ }),
  ).toBeVisible();
});
