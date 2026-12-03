import type {
  BusinessSettings,
  BusinessSettingsRecord,
} from "../domain/business-settings";
import type { PersonRef } from "../domain/types";
import type { ApiClient } from "./client";

const PATH = "/api/business-settings";

export interface BusinessSettingsData {
  settings: BusinessSettingsRecord;
  people: PersonRef[];
}

/** Reads and writes the team's settings. Every call returns what the server stored. */
export class BusinessSettingsStore {
  constructor(private readonly client: ApiClient) {}

  load(): Promise<BusinessSettingsData> {
    return this.client.request("GET", PATH);
  }

  save(values: BusinessSettings): Promise<BusinessSettingsData> {
    return this.client.request("PUT", PATH, values);
  }
}
