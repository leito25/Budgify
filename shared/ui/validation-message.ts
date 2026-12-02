import type { TranslationKey } from "../i18n";
import type { ValidationIssue } from "../domain/validation";
import type { SettingsIssue } from "../domain/business-settings";

/** The message for a settings rule that was broken, in plain words. */
export function settingsMessage(
  issue: SettingsIssue,
  t: (key: TranslationKey) => string,
): string {
  switch (issue.code) {
    case "required":
      return t("bizSettings.error.companyName");
    case "too_long":
      return t("bizSettings.error.tooLong").replace("{max}", String(issue.max));
    case "tax_rate_range":
      return t("bizSettings.error.taxRate");
    case "payment_terms_range":
      return t("bizSettings.error.paymentTerms");
    case "prefix_format":
      return t("bizSettings.error.prefix");
    case "prefix_clash":
      return t("bizSettings.error.prefixClash");
  }
}

export function validationMessage(
  issue: ValidationIssue,
  t: (key: TranslationKey) => string,
): string {
  switch (issue.code) {
    case "required":
      return t("common.required");
    case "invalid_date":
      return t("common.invalidDate");
    case "must_be_positive":
      return t("common.mustBePositive");
    case "must_be_positive_integer":
      return t("common.invalidTerm");
    case "must_be_nonnegative":
      return t("common.invalidRate");
    case "invalid_value":
      return t("common.invalidRate");
    case "derived_only":
      return t("common.status");
  }
}
