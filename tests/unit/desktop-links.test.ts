import { describe, expect, it } from "vitest";
import { linkAction } from "../../desktop/links";

describe("links", () => {
  it.each(["app://budgify/", "app://budgify/index.html#/loans"])(
    "keeps %s in the app",
    (address) => {
      expect(linkAction(address)).toBe("stay");
    },
  );

  it.each(["https://budgify.ng/help", "http://budgify.ng", "https://budgify/"])(
    "opens %s in the browser",
    (address) => {
      expect(linkAction(address)).toBe("browser");
    },
  );

  it.each([
    "file:///C:/Windows/System32/calc.exe",
    "javascript:alert(1)",
    "data:text/html,<p>hi</p>",
    "mailto:ana@budgify.ng",
    "ms-settings:privacy",
    "app://budgify.evil.ng/",
    "app://evil/budgify",
    "app://ana@budgify/",
    "app://budgify:80/",
    "not an address",
  ])("blocks %s", (address) => {
    expect(linkAction(address)).toBe("block");
  });
});
