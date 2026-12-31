import { describe, expect, it } from "vitest";
import { parseServiceAddress } from "../../desktop/service-address";

describe("service address", () => {
  it.each([
    ["https://budgify.ng", "https://budgify.ng"],
    ["https://budgify.ng/", "https://budgify.ng"],
    ["https://budgify.ng:8443", "https://budgify.ng:8443"],
  ])("accepts %s", (value, origin) => {
    expect(parseServiceAddress(value)).toBe(origin);
  });

  it.each([undefined, ""])("refuses a missing address (%j)", (value) => {
    expect(() => parseServiceAddress(value)).toThrow("missing");
  });

  it.each(["http://budgify.ng", "budgify.ng", "not an address", "ftp://a.ng"])(
    "refuses %s, which is not HTTPS",
    (value) => {
      expect(() => parseServiceAddress(value)).toThrow("HTTPS");
    },
  );

  it.each([
    "https://ana@budgify.ng",
    "https://ana:secret@budgify.ng",
    "https://budgify.ng/api",
    "https://budgify.ng/?a=1",
    "https://budgify.ng?",
    "https://budgify.ng/#top",
  ])("refuses %s, which is more than an origin", (value) => {
    expect(() => parseServiceAddress(value)).toThrow("origin only");
  });
});
