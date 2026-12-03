import type { PersonRef } from "./types";

export interface BusinessSettings {
  companyName: string;
  address: string;
  email: string;
  phone: string;
  taxRate: number;
  taxLabel: string;
  paymentTerms: number;
  quotePrefix: string;
  invoicePrefix: string;
}

export type SettingsField = keyof BusinessSettings;

/** What the server holds: the values, and who last changed them and when. */
export interface BusinessSettingsRecord extends BusinessSettings {
  changedBy: PersonRef | null;
  changedAt: string | null;
}

/** The form's typed text, before it is turned into numbers. */
export type SettingsDraft = Record<SettingsField, string>;

export interface SettingsIssue {
  field: SettingsField;
  code:
    | "required"
    | "too_long"
    | "tax_rate_range"
    | "payment_terms_range"
    | "prefix_format"
    | "prefix_clash";
  max?: number;
}

export const SETTINGS_LIMITS = {
  companyName: 120,
  address: 500,
  email: 254,
  phone: 40,
  taxLabel: 20,
} as const;

const PREFIX_PATTERN = /^[A-Za-z0-9-]{1,10}$/;
const OPTIONAL_TEXT = ["address", "email", "phone", "taxLabel"] as const;

export const BLANK_SETTINGS: BusinessSettings = {
  companyName: "",
  address: "",
  email: "",
  phone: "",
  taxRate: 0,
  taxLabel: "",
  paymentTerms: 30,
  quotePrefix: "QUO-",
  invoicePrefix: "INV-",
};

export function draftFromSettings(settings: BusinessSettings): SettingsDraft {
  return {
    companyName: settings.companyName,
    address: settings.address,
    email: settings.email,
    phone: settings.phone,
    taxRate: String(settings.taxRate),
    taxLabel: settings.taxLabel,
    paymentTerms: String(settings.paymentTerms),
    quotePrefix: settings.quotePrefix,
    invoicePrefix: settings.invoicePrefix,
  };
}

/** Typed text as a number: blank is missing, and text that is not a number is NaN. */
export function numberFromText(text: string): number | undefined {
  return text.trim() === "" ? undefined : Number(text);
}

/** The values to validate, with the typed numbers turned into numbers. */
export function settingsFromDraft(
  draft: SettingsDraft,
): Record<string, unknown> {
  return {
    ...draft,
    taxRate: numberFromText(draft.taxRate),
    paymentTerms: numberFromText(draft.paymentTerms),
  };
}

function isNumberUpTo(value: unknown, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= max
  );
}

// Counted in characters, as the API counts them.
function tooLong(value: string, max: number): boolean {
  return [...value.trim()].length > max;
}

function checkCompanyName(value: unknown): SettingsIssue[] {
  if (typeof value !== "string" || value.trim() === "")
    return [{ field: "companyName", code: "required" }];
  const max = SETTINGS_LIMITS.companyName;
  return tooLong(value, max)
    ? [{ field: "companyName", code: "too_long", max }]
    : [];
}

function checkOptionalText(input: Record<string, unknown>): SettingsIssue[] {
  return OPTIONAL_TEXT.flatMap((field) => {
    const value = input[field];
    const max = SETTINGS_LIMITS[field];
    return typeof value === "string" && tooLong(value, max)
      ? [{ field, code: "too_long" as const, max }]
      : [];
  });
}

function isPrefix(value: unknown): value is string {
  return typeof value === "string" && PREFIX_PATTERN.test(value);
}

function prefixesClash(quote: string, invoice: string): boolean {
  const [a, b] = [quote.toLowerCase(), invoice.toLowerCase()];
  return a.startsWith(b) || b.startsWith(a);
}

function checkPrefixes(input: Record<string, unknown>): SettingsIssue[] {
  const { quotePrefix, invoicePrefix } = input;
  const issues: SettingsIssue[] = [];
  if (!isPrefix(quotePrefix))
    issues.push({ field: "quotePrefix", code: "prefix_format" });
  if (!isPrefix(invoicePrefix))
    issues.push({ field: "invoicePrefix", code: "prefix_format" });
  else if (isPrefix(quotePrefix) && prefixesClash(quotePrefix, invoicePrefix))
    issues.push({ field: "invoicePrefix", code: "prefix_clash" });
  return issues;
}

/** The same rules as the API, which checks every value again. */
export function validateBusinessSettings(
  input: Record<string, unknown>,
): SettingsIssue[] {
  const issues = [...checkCompanyName(input.companyName)];
  issues.push(...checkOptionalText(input));
  if (!isNumberUpTo(input.taxRate, 100))
    issues.push({ field: "taxRate", code: "tax_rate_range" });
  const terms = input.paymentTerms;
  if (!isNumberUpTo(terms, 365) || !Number.isInteger(terms))
    issues.push({ field: "paymentTerms", code: "payment_terms_range" });
  issues.push(...checkPrefixes(input));
  return issues;
}

/** The values to send, once validation has passed. Text is trimmed, as the API trims it. */
export function settingsForSave(draft: SettingsDraft): BusinessSettings {
  return {
    companyName: draft.companyName.trim(),
    address: draft.address.trim(),
    email: draft.email.trim(),
    phone: draft.phone.trim(),
    taxRate: Number(draft.taxRate),
    taxLabel: draft.taxLabel.trim(),
    paymentTerms: Number(draft.paymentTerms),
    quotePrefix: draft.quotePrefix,
    invoicePrefix: draft.invoicePrefix,
  };
}
