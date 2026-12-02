export const PROFILE_FIELDS = ["name", "address", "email", "phone"] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

/** A person's own settings. Blank is an empty string. */
export type ProfileValues = Record<ProfileField, string>;

export interface Profile extends ProfileValues {
  /** When the server last saved a change, or null before the first save. */
  updatedAt: string | null;
}

export interface FieldChange {
  from: string;
  to: string;
}

export interface HistoryEntry {
  id: number;
  changedAt: string;
  changes: Partial<Record<ProfileField, FieldChange>>;
}

export const BLANK_PROFILE: ProfileValues = {
  name: "",
  address: "",
  email: "",
  phone: "",
};

// The same limits as api/shared/schemas.py; tests/fixtures/profile-cases.json holds both to them.
export const NAME_MAX = 100;
export const ADDRESS_MAX = 300;
export const EMAIL_MAX = 254;
export const PHONE_MAX = 30;
export const PHONE_MIN_DIGITS = 7;
export const PHONE_MAX_DIGITS = 15;

export type ProfileErrorKey =
  | "name.required"
  | "name.tooLong"
  | "address.tooLong"
  | "email.invalid"
  | "email.tooLong"
  | "phone.invalid"
  | "phone.tooLong"
  | "phone.tooFewDigits"
  | "phone.tooManyDigits"
  | "field.invalid";

export const PROFILE_ERROR_KEYS: readonly ProfileErrorKey[] = [
  "name.required",
  "name.tooLong",
  "address.tooLong",
  "email.invalid",
  "email.tooLong",
  "phone.invalid",
  "phone.tooLong",
  "phone.tooFewDigits",
  "phone.tooManyDigits",
  "field.invalid",
];

export type ProfileErrors = Partial<Record<ProfileField, ProfileErrorKey>>;

const EMAIL = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/;
const PHONE_CHARACTERS = /^[0-9 +\-().]*$/;

// Characters are counted as code points, as the API does, so an emoji counts once.
const length = (value: string) => [...value].length;

function nameError(name: string): ProfileErrorKey | undefined {
  if (!name) return "name.required";
  return length(name) > NAME_MAX ? "name.tooLong" : undefined;
}

function emailError(email: string): ProfileErrorKey | undefined {
  if (length(email) > EMAIL_MAX) return "email.tooLong";
  return email && !EMAIL.test(email) ? "email.invalid" : undefined;
}

function phoneError(phone: string): ProfileErrorKey | undefined {
  if (!phone) return undefined;
  if (!PHONE_CHARACTERS.test(phone)) return "phone.invalid";
  if (length(phone) > PHONE_MAX) return "phone.tooLong";
  const digits = phone.replace(/\D/g, "").length;
  if (digits < PHONE_MIN_DIGITS) return "phone.tooFewDigits";
  return digits > PHONE_MAX_DIGITS ? "phone.tooManyDigits" : undefined;
}

export function trimProfile(values: ProfileValues): ProfileValues {
  return {
    name: values.name.trim(),
    address: values.address.trim(),
    email: values.email.trim(),
    phone: values.phone.trim(),
  };
}

/** The first problem of each field, or nothing for a field that is fine. Values are trimmed first. */
export function validateProfile(values: ProfileValues): ProfileErrors {
  const trimmed = trimProfile(values);
  const found: ProfileErrors = {
    name: nameError(trimmed.name),
    address:
      length(trimmed.address) > ADDRESS_MAX ? "address.tooLong" : undefined,
    email: emailError(trimmed.email),
    phone: phoneError(trimmed.phone),
  };
  return Object.fromEntries(
    Object.entries(found).filter(([, key]) => key !== undefined),
  );
}
