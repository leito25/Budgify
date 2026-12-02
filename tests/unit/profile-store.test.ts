import { describe, expect, it, vi } from "vitest";
import { ApiError, type ApiClient } from "../../shared/api/client";
import {
  ProfileRefusedError,
  ProfileStore,
} from "../../shared/api/profile-store";

const values = { name: "  Ana Torres ", address: "", email: "", phone: "" };

function makeStore(outcome: { answer?: unknown; error?: unknown } = {}) {
  const request = vi.fn(() =>
    outcome.error
      ? Promise.reject(outcome.error)
      : Promise.resolve(outcome.answer),
  );
  return {
    store: new ProfileStore({ request } as unknown as ApiClient),
    request,
  };
}

describe("profile store", () => {
  it("reads the profile of whoever is signed in", async () => {
    const saved = { ...values, name: "Ana Torres", updatedAt: null };
    const { store, request } = makeStore({ answer: saved });
    expect(await store.get()).toEqual(saved);
    expect(request).toHaveBeenCalledWith("GET", "/api/profile");
  });

  it("sends trimmed values and nothing that names a person", async () => {
    const { store, request } = makeStore({ answer: {} });
    await store.save(values);
    expect(request).toHaveBeenCalledWith("PUT", "/api/profile", {
      name: "Ana Torres",
      address: "",
      email: "",
      phone: "",
    });
  });

  it("asks for a page of history", async () => {
    const { store, request } = makeStore({ answer: { entries: [], total: 0 } });
    await store.getHistory(50, 100);
    expect(request).toHaveBeenCalledWith(
      "GET",
      "/api/profile/history?limit=50&offset=100",
    );
  });

  it("maps the field messages from the server to the form fields", async () => {
    const detail = [
      { field: "email", key: "email.invalid", message: "Email is wrong." },
      { field: "phone", key: "phone.tooLong", message: "Phone is long." },
      { field: "other", key: "field.unknown", message: "Not allowed." },
    ];
    const { store } = makeStore({ error: new ApiError("x", 422, detail) });
    const refused = await store.save(values).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ProfileRefusedError);
    expect((refused as ProfileRefusedError).errors).toEqual({
      email: "email.invalid",
      phone: "phone.tooLong",
    });
  });

  it.each([
    ["a network failure", new ApiError("Could not be reached.", null)],
    ["a server error", new ApiError("The database is down.", 500)],
    ["a 422 with no field messages", new ApiError("x", 422, "text")],
    [
      "a 422 for fields it does not know",
      new ApiError("x", 422, [{ field: "z", key: "k" }]),
    ],
  ])("passes on %s unchanged", async (_name, error) => {
    const { store } = makeStore({ error });
    await expect(store.save(values)).rejects.toBe(error);
  });
});
