import {
  isPreferenceChanges,
  isPreferences,
  type PreferenceChanges,
  type Preferences,
} from "../domain/preferences";
import type { ApiClient } from "./client";

function checked(value: unknown): Preferences {
  if (!isPreferences(value))
    throw new Error("The server sent preferences this app cannot use.");
  return value;
}

/** Reads and writes the signed-in account's choices. The server decides whose. */
export class PreferencesStore {
  constructor(private readonly client: ApiClient) {}

  /** Null when nothing is saved yet; a failure to find out throws. */
  async get(): Promise<Preferences | null> {
    const body = await this.client.request<{ preferences?: unknown }>(
      "GET",
      "/api/preferences",
    );
    return body.preferences === null ? null : checked(body.preferences);
  }

  async save(changes: PreferenceChanges): Promise<Preferences> {
    if (!isPreferenceChanges(changes))
      throw new Error("These preferences cannot be saved.");
    return checked(
      await this.client.request<unknown>("PATCH", "/api/preferences", changes),
    );
  }
}
