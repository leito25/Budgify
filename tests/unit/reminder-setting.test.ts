// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { SessionManager } from "../../shared/auth/session";
import {
  isReminderOn,
  saveReminderChoice,
} from "../../shared/reminders/setting";
import { createInitialState } from "../../shared/storage/seed";
import { createBrowserRepository } from "../../shared/storage/repository";

beforeEach(() => localStorage.clear());

describe("the reminder choice", () => {
  it("is off by default, and kept per account", () => {
    expect(isReminderOn("ana")).toBe(false);

    saveReminderChoice("ana", true);

    expect([isReminderOn("ana"), isReminderOn("sam")]).toEqual([true, false]);
    saveReminderChoice("sam", true);
    saveReminderChoice("ana", false);
    expect([isReminderOn("ana"), isReminderOn("sam")]).toEqual([false, true]);
  });

  it("survives sign-out and Personal Reset", async () => {
    saveReminderChoice("ana", true);
    const { repository } = await createBrowserRepository();

    new SessionManager({
      supabaseUrl: "",
      supabasePublishableKey: "",
    }).signOut();
    await repository.load(createInitialState());
    await repository.reset(createInitialState());

    expect(isReminderOn("ana")).toBe(true);
  });

  it.each(["not json", '{"ana":true}'])("reads %s as off", (saved) => {
    localStorage.setItem("budgify-reminders", saved);

    expect(isReminderOn("ana")).toBe(false);
  });
});
