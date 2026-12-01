import type { TranslationKey } from "../i18n";
import type { ValidationIssue } from "../domain/validation";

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
