import type {
  AnswerResponse,
  ChallengeProgress,
  OptionId,
} from "../domain/challenges";
import type { ApiClient } from "./client";

/** Reads Money Mastery progress and sends answers. The server holds every answer. */
export class ChallengeStore {
  constructor(private readonly client: ApiClient) {}

  async load(): Promise<ChallengeProgress> {
    const response = await this.client.request<ChallengeProgress>(
      "GET",
      "/api/challenges",
    );
    return { challenges: response.challenges };
  }

  answer(number: number, option: OptionId): Promise<AnswerResponse> {
    return this.client.request<AnswerResponse>(
      "POST",
      `/api/challenges/${number}/answer`,
      { option },
    );
  }
}
