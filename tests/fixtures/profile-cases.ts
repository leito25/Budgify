import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ProfileValues } from "../../shared/domain/profile";

type Raw = string | { repeat: string; times: number; suffix?: string };

interface RawCase {
  id: string;
  input: Record<string, Raw>;
  errors?: Record<string, string>;
}

// The same file the API tests read, so the two sets of rules cannot drift apart.
const file = JSON.parse(
  readFileSync(resolve("tests/fixtures/profile-cases.json"), "utf8"),
) as { valid: RawCase[]; invalid: RawCase[] };

function expand(value: Raw): string {
  return typeof value === "string"
    ? value
    : value.repeat.repeat(value.times) + (value.suffix ?? "");
}

function values(input: RawCase["input"]): ProfileValues {
  const expanded = Object.fromEntries(
    Object.entries(input).map(([field, value]) => [field, expand(value)]),
  );
  return { name: "", address: "", email: "", phone: "", ...expanded };
}

export const VALID_CASES = file.valid.map((item) => ({
  id: item.id,
  values: values(item.input),
}));

export const INVALID_CASES = file.invalid.map((item) => ({
  id: item.id,
  values: values(item.input),
  errors: item.errors ?? {},
}));
