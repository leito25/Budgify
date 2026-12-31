import { expect, test } from "@playwright/test";
import { signIn, watchBrowserErrors } from "./support";

test("the web app shows nothing that belongs to the Android app", async ({
  page,
}) => {
  const errors = watchBrowserErrors(page);
  await signIn(page);
  const notice = page.getByText("entered on the web do not appear");
  await expect(notice).toHaveCount(0);

  await page.goto("/#settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Payment reminders" }),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "This phone" })).toHaveCount(
    0,
  );
  await expect(notice).toHaveCount(0);

  await page.goto("/#reports");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download amortization CSV" }).click();
  expect((await downloading).suggestedFilename()).toBe(
    "budgify-personal-amortization.csv",
  );
  expect(errors).toEqual([]);
});

test("the server allows the app's origin and refuses another", async ({
  request,
}) => {
  const preflight = (origin: string) =>
    request.fetch("/api/preferences", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });

  const allowed = await preflight("https://localhost");
  expect(allowed.headers()["access-control-allow-origin"]).toBe(
    "https://localhost",
  );
  const refused = await preflight("https://other.example.ng");
  expect(refused.headers()["access-control-allow-origin"]).toBeUndefined();
});
