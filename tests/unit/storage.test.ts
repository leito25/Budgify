import { describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { IndexedDbStorageBackend } from "../../shared/storage/db";
import {
  RecoveryRequiredError,
  StorageRepository,
  StorageWriteError,
  type StorageBackend,
} from "../../shared/storage/repository";
import { MemoryStorageBackend } from "../../shared/storage/fallback";
import { createInitialState } from "../../shared/storage/seed";
import {
  countedRecords,
  removeCopied,
} from "../../shared/domain/device-records";
import { earlierSamples, usedDevice } from "../fixtures/device-records";
import type { AppState } from "../../shared/storage/model";
import { makeLoan, testPerson } from "../fixtures/loans";

class TestBackend implements StorageBackend {
  private readonly values = new Map<string, string>();
  failReads = false;
  failWrites = false;
  failRemoves = false;
  readonly mode: StorageBackend["mode"];

  constructor(mode: StorageBackend["mode"]) {
    this.mode = mode;
  }

  async get(key: string): Promise<string | null> {
    if (this.failReads) throw new Error("read failed");
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    if (this.failWrites) throw new Error("write failed");
    this.values.set(key, value);
  }

  async remove(key: string): Promise<void> {
    if (this.failRemoves) throw new Error("remove failed");
    this.values.delete(key);
  }
}

/** State as an earlier version saved it, with its Personal samples. */
function earlierState(): AppState {
  const state = createInitialState();
  state.workspaces.personal = earlierSamples();
  return state;
}

describe("storage repository", () => {
  it("loads data with and without the preference fields", async () => {
    const backend = new MemoryStorageBackend();
    const initial = createInitialState();
    const before = await new StorageRepository([backend]).load(initial);
    expect(before.preferencesOwner).toBeUndefined();
    const saved = {
      ...initial,
      preferencesOwner: "test-person-ana",
      signedOutLanguage: "es" as const,
    };
    const repository = new StorageRepository([backend]);
    await repository.load(initial);
    await repository.update(() => saved);
    expect(await new StorageRepository([backend]).load(initial)).toEqual(saved);
  });

  it("round-trips and removes IndexedDB records", async () => {
    const previous = globalThis.indexedDB;
    Object.defineProperty(globalThis, "indexedDB", {
      value: new IDBFactory(),
      configurable: true,
    });
    try {
      const backend = await IndexedDbStorageBackend.open("unit-storage");
      expect(await backend.get("missing")).toBeNull();
      await backend.set("profile", "saved");
      expect(await backend.get("profile")).toBe("saved");
      await backend.remove("profile");
      expect(await backend.get("profile")).toBeNull();
    } finally {
      if (previous === undefined)
        delete (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      else
        Object.defineProperty(globalThis, "indexedDB", {
          value: previous,
          configurable: true,
        });
    }
  });
  it("round-trips separate workspaces and persists only after a successful write", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    const initial = earlierState();
    await repository.load(initial);
    await repository.update((state) => {
      state.workspaces.personal.income = [];
      return state;
    });

    const restored = new StorageRepository([backend]);
    const loaded = await restored.load(initial);
    expect(loaded.workspaces.personal.income).toEqual([]);
    expect(loaded.workspaces.personal.loans).not.toEqual([]);

    backend.failWrites = true;
    await expect(
      repository.update((state) => {
        state.language = "es";
        return state;
      }),
    ).rejects.toBeInstanceOf(StorageWriteError);
    expect(repository.getState()?.language).toBe("en");
  });

  it("serializes concurrent writes and resets without losing saved changes", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    const initial = createInitialState();
    await repository.load(initial);
    let release = () => {};
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    const set = backend.set.bind(backend);
    vi.spyOn(backend, "set").mockImplementationOnce(async (key, value) => {
      await blocked;
      await set(key, value);
    });

    const theme = repository.update((state) => ({ ...state, theme: "dark" }));
    const setup = repository.update((state) => ({
      ...state,
      hasChosenWorkspace: true,
    }));
    release();
    expect((await theme).theme).toBe("dark");
    const saved = await setup;
    expect(saved).toMatchObject({ theme: "dark", hasChosenWorkspace: true });
    expect(await new StorageRepository([backend]).load(initial)).toEqual(saved);

    const update = repository.update((state) => ({ ...state, theme: "light" }));
    const reset = repository.reset(initial);
    await update;
    expect(await reset).toEqual(initial);
    expect(await new StorageRepository([backend]).load(initial)).toEqual(
      initial,
    );
  });

  it("reports a failed queued write and allows a later write to use saved data", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    await repository.load(createInitialState());
    vi.spyOn(backend, "set").mockRejectedValueOnce(new Error("write failed"));

    const failed = repository.update((state) => ({ ...state, theme: "dark" }));
    const saved = repository.update((state) => ({
      ...state,
      language: "es",
    }));
    await expect(failed).rejects.toBeInstanceOf(StorageWriteError);
    expect(await saved).toMatchObject({ theme: "light", language: "es" });
  });

  it("falls back to localStorage and then memory when initial storage is unavailable", async () => {
    const broken = new TestBackend("indexeddb");
    broken.failWrites = true;
    const local = new TestBackend("localstorage");
    const memory = new MemoryStorageBackend();
    const repository = new StorageRepository([broken, local, memory]);
    await repository.load(createInitialState());
    expect(repository.mode).toBe("localstorage");

    const brokenLocal = new TestBackend("localstorage");
    brokenLocal.failWrites = true;
    const memoryRepository = new StorageRepository([
      broken,
      brokenLocal,
      memory,
    ]);
    await memoryRepository.load(createInitialState());
    expect(memoryRepository.mode).toBe("memory");
    expect(repository.warnings.length).toBeGreaterThan(0);
  });

  it("reports failed writes rather than switching to storage hidden by an older profile", async () => {
    const primary = new TestBackend("indexeddb");
    const fallback = new TestBackend("localstorage");
    const repository = new StorageRepository([primary, fallback]);
    await repository.load(createInitialState());
    primary.failWrites = true;
    await expect(
      repository.update((state) => ({ ...state, hasChosenWorkspace: true })),
    ).rejects.toBeInstanceOf(StorageWriteError);
    expect(repository.getState()?.hasChosenWorkspace).toBe(false);
    expect(await fallback.get("budgify-state")).toBeNull();
  });

  it("backs up an old schema before migrating and preserves it when migration fails", async () => {
    const backend = new TestBackend("indexeddb");
    const oldState = createInitialState();
    const original = JSON.stringify({ schemaVersion: 0, data: oldState });
    await backend.set("budgify-state", original);
    const repository = new StorageRepository([backend]);

    await expect(repository.load(oldState)).rejects.toBeInstanceOf(
      RecoveryRequiredError,
    );
    expect(await backend.get("budgify-state")).toBe(original);
    expect(await backend.get("budgify-state-backup-v0")).toBe(original);
  });

  it("migrates a schema-4 profile by dropping it and keeping Personal data", async () => {
    const backend = new TestBackend("indexeddb");
    const state = createInitialState();
    const schemaV4 = {
      ...state,
      schemaVersion: 4,
      userName: "Alex",
      isSignedIn: true,
      hasSignedIn: true,
      workspaces: {
        personal: state.workspaces.personal,
        business: {
          ...state.workspaces.business,
          displayCurrency: "USD",
          loans: [state.workspaces.personal.loans[0]],
          income: [state.workspaces.personal.income[0]],
        },
      },
    } as Record<string, unknown>;
    delete schemaV4.hasChosenWorkspace;
    const original = JSON.stringify({ schemaVersion: 4, data: schemaV4 });
    await backend.set("budgify-state", original);

    const repository = new StorageRepository([backend]);
    const loaded = await repository.load(createInitialState());

    expect(loaded.schemaVersion).toBe(6);
    expect(loaded).not.toHaveProperty("userName");
    expect(loaded).not.toHaveProperty("isSignedIn");
    expect(loaded).not.toHaveProperty("hasSignedIn");
    expect(loaded.hasChosenWorkspace).toBe(true);
    expect(loaded.workspaces.personal).toEqual(state.workspaces.personal);
    expect(loaded.workspaces.business).toMatchObject({
      displayCurrency: "USD",
      loans: [],
      payments: [],
      income: [],
    });
    expect(await backend.get("budgify-state-backup-v4")).toBe(original);
    expect(
      await new StorageRepository([backend]).load(createInitialState()),
    ).toEqual(loaded);
  });

  it("migrates a legacy profile through every step to schema 6", async () => {
    const backend = new TestBackend("indexeddb");
    const state = earlierState();
    const legacy: Record<string, unknown> = {
      ...state,
      schemaVersion: 1,
      userName: "Alex",
      hasSignedIn: true,
    };
    for (const key of ["theme", "exchangeRateCache", "hasChosenWorkspace"])
      delete legacy[key];
    const original = JSON.stringify({ schemaVersion: 1, data: legacy });
    await backend.set("budgify-state", original);

    const loaded = await new StorageRepository([backend]).load(state);
    expect(loaded.schemaVersion).toBe(6);
    expect(loaded.theme).toBe("light");
    expect(loaded.hasChosenWorkspace).toBe(true);
    expect(loaded.workspaces.personal.income[0].source).toBe("Monthly salary");
    expect(await backend.get("budgify-state-backup-v1")).toBe(original);
  });

  const scenario = { personal: { mode: "personal", month: 3 } };

  /** A schema 5 state with a loan, income, a payment and scenario progress. */
  function schemaV5() {
    const state = createInitialState();
    state.hasChosenWorkspace = true;
    state.workspaces.personal.payments = [
      {
        loanId: "personal-grocery",
        installmentIndex: 1,
        paidDate: "2026-11-22",
        scheduledAmountMinor: 100,
        penaltyMinor: 0,
        totalPaidMinor: 100,
      },
    ];
    const old = { ...state, schemaVersion: 5, gameProgress: scenario };
    return {
      state,
      raw: JSON.stringify({ schemaVersion: 5, data: old }),
    };
  }

  it("migrates schema 5 by removing only the scenario progress", async () => {
    const backend = new TestBackend("indexeddb");
    const { state, raw } = schemaV5();
    await backend.set("budgify-state", raw);

    const loaded = await new StorageRepository([backend]).load(
      createInitialState(),
    );

    expect(loaded).toEqual(state);
    expect(await backend.get("budgify-state")).not.toContain("gameProgress");
    expect(JSON.parse((await backend.get("budgify-state-backup-v5"))!)).toEqual(
      { schemaVersion: 5, data: { ...state, schemaVersion: 5 } },
    );
  });

  it("removes only the scenario progress from older backups", async () => {
    const backend = new TestBackend("indexeddb");
    const older = { userName: "Alex", gameProgress: scenario };
    await backend.set(
      "budgify-state-backup-v4",
      JSON.stringify({ schemaVersion: 4, data: older }),
    );
    await backend.set("budgify-state-backup-v3", "not JSON");
    await backend.set("budgify-state", schemaV5().raw);

    await new StorageRepository([backend]).load(createInitialState());

    expect(JSON.parse((await backend.get("budgify-state-backup-v4"))!)).toEqual(
      { schemaVersion: 4, data: { userName: "Alex" } },
    );
    expect(await backend.get("budgify-state-backup-v3")).toBe("not JSON");
  });

  it("still loads when a backup cannot be cleaned", async () => {
    const backend = new TestBackend("indexeddb");
    const { state, raw } = schemaV5();
    await backend.set("budgify-state", raw);
    const set = backend.set.bind(backend);
    let backupWrites = 0;
    vi.spyOn(backend, "set").mockImplementation(async (key, value) => {
      if (key.endsWith("-v5") && ++backupWrites > 1)
        throw new Error("write failed");
      await set(key, value);
    });

    const repository = new StorageRepository([backend]);
    expect(await repository.load(createInitialState())).toEqual(state);
    expect(repository.warnings).toContain("indexeddb: write failed");
  });

  it("accepts the system theme", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    await repository.load(createInitialState());
    await repository.update((state) => ({ ...state, theme: "system" }));
    const restored = await new StorageRepository([backend]).load(
      createInitialState(),
    );
    expect(restored.theme).toBe("system");
  });

  it("keeps audit fields on loans, payments and income through a save", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    await repository.load(createInitialState());
    const audit = {
      addedBy: testPerson,
      addedAt: "2026-11-20T10:00:00Z",
      changedBy: testPerson,
      changedAt: "2026-11-21T10:00:00Z",
    };
    await repository.update((state) => {
      const business = state.workspaces.business;
      business.loans = [makeLoan(audit)];
      business.payments = [
        {
          loanId: "loan-1",
          installmentIndex: 1,
          paidDate: "2026-11-22",
          scheduledAmountMinor: 100,
          penaltyMinor: 0,
          totalPaidMinor: 100,
          ...audit,
          settledBy: testPerson,
          settledAt: "2026-11-22T10:00:00Z",
        },
      ];
      business.income = [
        {
          id: "income-1",
          source: "Sales",
          description: "",
          amountMinor: 500,
          dateReceived: "2026-11-22",
          frequency: "one_time",
          ...audit,
        },
      ];
      return state;
    });

    const loaded = await new StorageRepository([backend]).load(
      createInitialState(),
    );
    const business = loaded.workspaces.business;
    expect(business.loans[0]).toMatchObject(audit);
    expect(business.payments[0]).toMatchObject({
      ...audit,
      settledBy: testPerson,
      settledAt: "2026-11-22T10:00:00Z",
    });
    expect(business.income[0]).toMatchObject(audit);
  });

  it("migrates schema-v3 currency data without rewriting base monetary values", async () => {
    const backend = new TestBackend("indexeddb");
    const state = earlierState();
    const schemaV3 = {
      ...state,
      schemaVersion: 3,
      userName: null,
      hasSignedIn: false,
      exchangeRateCache: undefined,
      workspaces: {
        personal: {
          ...state.workspaces.personal,
          currency: "COP",
        },
        business: {
          ...state.workspaces.business,
          currency: "USD",
        },
      },
    } as unknown as Record<string, unknown>;
    delete schemaV3.exchangeRateCache;
    delete (schemaV3.workspaces as Record<string, Record<string, unknown>>)
      .personal.baseCurrency;
    delete (schemaV3.workspaces as Record<string, Record<string, unknown>>)
      .personal.displayCurrency;
    delete (schemaV3.workspaces as Record<string, Record<string, unknown>>)
      .business.baseCurrency;
    delete (schemaV3.workspaces as Record<string, Record<string, unknown>>)
      .business.displayCurrency;
    const personalPrincipal = state.workspaces.personal.loans[0].principalMinor;
    const original = JSON.stringify({ schemaVersion: 3, data: schemaV3 });
    await backend.set("budgify-state", original);

    const repository = new StorageRepository([backend]);
    const loaded = await repository.load(createInitialState());

    expect(loaded.schemaVersion).toBe(6);
    expect(loaded.exchangeRateCache).toEqual({});
    expect(loaded.workspaces.personal.baseCurrency).toBe("COP");
    expect(loaded.workspaces.personal.displayCurrency).toBe("COP");
    expect(loaded.workspaces.business.baseCurrency).toBe("USD");
    expect(loaded.workspaces.business.displayCurrency).toBe("USD");
    expect(loaded.workspaces.personal.loans[0].principalMinor).toBe(
      personalPrincipal,
    );
    expect(await backend.get("budgify-state-backup-v3")).toBe(original);
  });

  it("resets to the given state, keeping the browser set up", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    await repository.load(earlierState());
    await repository.update((state) => {
      state.hasChosenWorkspace = true;
      state.workspaces.personal.income[0].source = "Saved income";
      return state;
    });

    const restored = new StorageRepository([backend]);
    const saved = await restored.load(createInitialState());
    expect(saved.workspaces.personal.income[0].source).toBe("Saved income");
    const reset = await restored.reset({
      ...createInitialState(),
      hasChosenWorkspace: true,
    });
    expect(reset.hasChosenWorkspace).toBe(true);
    expect(reset.workspaces.personal.income).toEqual([]);
  });

  it("removes migration backups containing the old profile on reset", async () => {
    const backend = new TestBackend("indexeddb");
    const fallback = new TestBackend("localstorage");
    const legacy: Record<string, unknown> = {
      ...createInitialState(),
      userName: "Alex",
      hasSignedIn: true,
    };
    delete legacy.hasChosenWorkspace;
    await backend.set(
      "budgify-state",
      JSON.stringify({ schemaVersion: 4, data: legacy }),
    );
    await fallback.set("budgify-state", "old profile");
    await fallback.set("budgify-state-backup-v4", "old backup");
    const repository = new StorageRepository([backend, fallback]);
    await repository.load(createInitialState());
    expect(await backend.get("budgify-state-backup-v4")).not.toBeNull();
    await repository.reset({
      ...createInitialState(),
      hasChosenWorkspace: true,
    });
    expect(await backend.get("budgify-state-backup-v4")).toBeNull();
    expect(await fallback.get("budgify-state")).toBeNull();
    expect(await fallback.get("budgify-state-backup-v4")).toBeNull();
  });

  it("reports backup removal failure without replacing the current profile", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    const initial: AppState = {
      ...createInitialState(),
      hasChosenWorkspace: true,
    };
    await repository.load(initial);
    backend.failRemoves = true;
    await expect(
      repository.reset({ ...createInitialState(), hasChosenWorkspace: true }),
    ).rejects.toBeInstanceOf(StorageWriteError);
    expect(repository.getState()).toEqual(initial);
  });

  it("does not allow a failed reset write to appear successful", async () => {
    const backend = new TestBackend("indexeddb");
    const repository = new StorageRepository([backend]);
    const initial: AppState = {
      ...createInitialState(),
      hasChosenWorkspace: true,
    };
    await repository.load(initial);
    backend.failWrites = true;
    await expect(
      repository.reset({ ...createInitialState(), hasChosenWorkspace: true }),
    ).rejects.toBeInstanceOf(StorageWriteError);
    expect(repository.getState()).toEqual(initial);
  });
});

describe("two tabs on one browser", () => {
  async function twoRepositories() {
    const backend = new TestBackend("indexeddb");
    const first = new StorageRepository([backend]);
    const second = new StorageRepository([backend]);
    await first.load(createInitialState());
    await second.load(createInitialState());
    return { backend, first, second };
  }

  it("keeps the other's changes when the stale one writes", async () => {
    const { first, second } = await twoRepositories();
    await first.update((state) => ({ ...state, theme: "dark" }));
    const next = await second.update((state) => ({
      ...state,
      language: "es",
    }));
    expect(next).toMatchObject({ theme: "dark", language: "es" });
  });

  it("returns what the other saved on refresh", async () => {
    const { first, second } = await twoRepositories();
    await first.update((state) => ({ ...state, theme: "dark" }));
    expect((await second.refresh()).theme).toBe("dark");
    expect(second.getState()?.theme).toBe("dark");
  });

  it("does not overwrite data it cannot read", async () => {
    const { backend, first } = await twoRepositories();
    await backend.set("budgify-state", "invalid");
    await expect(
      first.update((state) => ({ ...state, theme: "dark" })),
    ).rejects.toBeInstanceOf(StorageWriteError);
    expect(await backend.get("budgify-state")).toBe("invalid");
  });
});

describe("removing Personal records", () => {
  const withRecords = (): AppState => {
    const state = createInitialState();
    state.workspaces.personal = usedDevice();
    return state;
  };
  const envelope = (state: AppState, version: number) =>
    JSON.stringify({ schemaVersion: version, data: state });
  const personalIn = async (backend: StorageBackend, key: string) =>
    (JSON.parse((await backend.get(key))!) as { data: AppState }).data
      .workspaces.personal;

  it("loads the copy fields", async () => {
    const backend = new MemoryStorageBackend();
    const repository = new StorageRepository([backend]);
    await repository.load(createInitialState());
    const sent = countedRecords(usedDevice());
    await repository.update((state) => ({
      ...state,
      copyOfferClosed: true,
      pendingCopies: {
        "test-person-ana": {
          sent,
          payload: { ...sent, copyId: "c1", income: [] },
        },
      },
    }));

    const loaded = await new StorageRepository([backend]).load(
      createInitialState(),
    );

    expect(loaded.copyOfferClosed).toBe(true);
    expect(loaded.pendingCopies?.["test-person-ana"].payload.copyId).toBe("c1");
  });

  it("cleans backups and the other storage, and keeps the rest of them", async () => {
    const active = new TestBackend("indexeddb");
    const other = new TestBackend("localstorage");
    await active.set("budgify-state", envelope(withRecords(), 6));
    await active.set("budgify-state-backup-v4", envelope(withRecords(), 4));
    await other.set("budgify-state", envelope(withRecords(), 6));
    const repository = new StorageRepository([active, other]);
    await repository.load(createInitialState());
    const sent = countedRecords(usedDevice());

    await repository.removePersonalRecords((state) => ({
      ...state,
      workspaces: {
        ...state.workspaces,
        personal: removeCopied(state.workspaces.personal, sent),
      },
    }));

    for (const [backend, key] of [
      [active, "budgify-state"],
      [active, "budgify-state-backup-v4"],
      [other, "budgify-state"],
    ] as const) {
      expect(await personalIn(backend, key)).toMatchObject({
        loans: [],
        payments: [],
        income: [],
      });
    }
    expect((await personalIn(active, "budgify-state-backup-v4")).region).toBe(
      "US",
    );
  });
});
