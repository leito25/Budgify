import { describe, expect, it } from "vitest";
import { trimProfile, validateProfile } from "../../shared/domain/profile";
import { INVALID_CASES, VALID_CASES } from "../fixtures/profile-cases";

describe("validateProfile", () => {
  it.each(VALID_CASES)("accepts $id", ({ values }) => {
    expect(validateProfile(values)).toEqual({});
  });

  it.each(INVALID_CASES)("refuses $id", ({ values, errors }) => {
    expect(validateProfile(values)).toEqual(errors);
  });

  it("trims before it checks", () => {
    const blankName = { name: "  ", address: "", email: "", phone: "" };
    expect(validateProfile(blankName)).toEqual({ name: "name.required" });
    expect(
      trimProfile({ name: " Ana ", address: "\nx\n", email: " ", phone: "" }),
    ).toEqual({ name: "Ana", address: "x", email: "", phone: "" });
  });
});
