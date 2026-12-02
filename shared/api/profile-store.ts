import {
  PROFILE_ERROR_KEYS,
  PROFILE_FIELDS,
  trimProfile,
  type HistoryEntry,
  type Profile,
  type ProfileErrorKey,
  type ProfileErrors,
  type ProfileValues,
} from "../domain/profile";
import { ApiError, type ApiClient } from "./client";

export interface HistoryPage {
  entries: HistoryEntry[];
  total: number;
}

/** The server refused the values; each message names its field. */
export class ProfileRefusedError extends Error {
  constructor(readonly errors: ProfileErrors) {
    super("The settings were refused.");
    this.name = "ProfileRefusedError";
  }
}

interface FieldProblem {
  field: string;
  key: string;
}

function isProblemList(detail: unknown): detail is FieldProblem[] {
  return (
    Array.isArray(detail) &&
    detail.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        typeof item.field === "string" &&
        typeof item.key === "string",
    )
  );
}

// A message this version of the page has no text for still shows as a problem.
function knownKey(key: string): ProfileErrorKey {
  return (PROFILE_ERROR_KEYS as readonly string[]).includes(key)
    ? (key as ProfileErrorKey)
    : "field.invalid";
}

function refusal(error: unknown): ProfileRefusedError | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null;
  if (!isProblemList(error.detail)) return null;
  const errors: ProfileErrors = {};
  for (const problem of error.detail) {
    if ((PROFILE_FIELDS as readonly string[]).includes(problem.field))
      errors[problem.field as keyof ProfileValues] = knownKey(problem.key);
  }
  return Object.keys(errors).length > 0
    ? new ProfileRefusedError(errors)
    : null;
}

/** Reads and writes the signed-in person's own settings. The server decides who that is. */
export class ProfileStore {
  constructor(private readonly client: ApiClient) {}

  get(): Promise<Profile> {
    return this.client.request<Profile>("GET", "/api/profile");
  }

  async save(values: ProfileValues): Promise<Profile> {
    try {
      return await this.client.request<Profile>(
        "PUT",
        "/api/profile",
        trimProfile(values),
      );
    } catch (error) {
      throw refusal(error) ?? error;
    }
  }

  getHistory(limit: number, offset: number): Promise<HistoryPage> {
    return this.client.request<HistoryPage>(
      "GET",
      `/api/profile/history?limit=${limit}&offset=${offset}`,
    );
  }
}
