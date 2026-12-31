import { vi } from "vitest";
import {
  BLANK_SETTINGS,
  validateBusinessSettings,
} from "../../shared/domain/business-settings";

const SAMPLE_PERSON = {
  id: "sample-person",
  name: "Sample Team",
  email: "team@sample-business.ng",
};
export const ANA = {
  id: "test-person-ana",
  name: "Ana Test",
  email: "ana@budgify.ng",
};
export const TEST_PASSWORD = "test-password";
const NOW = "2026-11-23T12:00:00+00:00";

type Json = Record<string, unknown>;

function audit(person: typeof ANA | typeof SAMPLE_PERSON) {
  return {
    addedBy: person,
    addedAt: NOW,
    changedBy: person,
    changedAt: NOW,
  };
}

function sampleLoan(
  key: string,
  name: string,
  principalMinor: number,
  due: string,
) {
  return {
    id: `business-${key}`,
    name,
    description: "",
    principalMinor,
    termMonths: 12,
    rate: 0.22,
    rateBasis: "effective_annual",
    interestType: "compound",
    penaltyRateAnnual: 0.12,
    firstDueDate: due,
    createdAt: NOW,
    ...audit(SAMPLE_PERSON),
  };
}

const CORRECT_OPTIONS = ["b", "a", "c", "c", "b", "c", "b", "c", "a", "c"];

interface Records {
  loans: Json[];
  payments: Json[];
  income: Json[];
}

type PersonalRecords = Records & { baseCurrency: string };

/** What the server writes for a new workspace, dated from the test clock. */
function personalSamples(baseCurrency: string): PersonalRecords {
  const day = (offset: number) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };
  const loan = (
    key: string,
    name: string,
    principalMinor: number,
    termMonths: number,
    due: number,
    rate: number,
    interestType: string,
  ) => ({
    id: `sample-${key}`,
    name,
    description: "",
    principalMinor,
    termMonths,
    rate,
    rateBasis: "apr",
    interestType,
    penaltyRateAnnual: 0.12,
    firstDueDate: day(due),
    createdAt: NOW,
  });
  const income = (
    key: string,
    source: string,
    amountMinor: number,
    frequency: string,
  ) => ({
    id: `sample-${key}`,
    source,
    description: "",
    amountMinor,
    dateReceived: day(0),
    frequency,
  });
  return {
    baseCurrency,
    loans: [
      loan("grocery", "Grocery installment", 270_000, 3, -10, 0.18, "simple"),
      loan("microloan", "Personal microloan", 550_000, 8, 10, 0.24, "compound"),
    ],
    payments: [],
    income: [
      income("salary", "Monthly salary", 480_000, "recurring"),
      income("bonus", "One-time bonus", 75_000, "one_time"),
    ],
  };
}

interface FakeChallenge {
  wrongAttempts: number;
  finished: boolean;
  revealed: boolean;
}

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
  });
}

/** An in-memory copy of the app's API and Supabase sign-in, for unit tests. */
export class FakeBackend {
  region = "CO";
  baseCurrency = "COP";
  loans: Json[] = [
    sampleLoan("cafe", "Coffee equipment", 18_000_000, "2026-11-13"),
    sampleLoan("bakery", "Bakery oven", 12_500_000, "2026-12-08"),
    sampleLoan("delivery", "Delivery equipment", 9_000_000, "2026-12-18"),
  ];
  payments: Json[] = [];
  income: Json[] = [
    {
      id: "business-sales",
      source: "Monthly sales",
      description: "",
      amountMinor: 60_000_000,
      dateReceived: "2026-11-23",
      frequency: "recurring",
      ...audit(SAMPLE_PERSON),
    },
    {
      id: "business-order",
      source: "Panadería seasonal order",
      description: "",
      amountMinor: 4_000_000,
      dateReceived: "2026-11-23",
      frequency: "one_time",
      ...audit(SAMPLE_PERSON),
    },
  ];
  settings: Json = {
    companyName: "Casa Norte Café",
    address: "Calle 1 # 2-3",
    email: "hola@casa-norte.ng",
    phone: "+000 000 000 0000",
    taxRate: 19,
    taxLabel: "IVA",
    paymentTerms: 30,
    quotePrefix: "QUO-",
    invoicePrefix: "INV-",
    changedBy: SAMPLE_PERSON,
    changedAt: NOW,
  };
  people: Json[] = [ANA];
  /** Makes the next settings save fail as the server would, with these field messages. */
  rejectNextSettings: Record<string, string> | null = null;
  failSettingsLoad = false;

  /** The signed-in person's settings. Ana has a name, so only tests about a blank name change it. */
  profile: Json = {
    name: ANA.name,
    address: "",
    email: "",
    phone: "",
    updatedAt: NOW,
  };
  history: Json[] = [];
  failProfileLoad = false;

  /** Ana's saved choices. Saved by default, so most tests open straight away. */
  preferences: Json | null = {
    workspace: "personal",
    currency: "USD",
    language: "en",
  };
  failPreferencesLoad = false;
  failPreferencesSave = false;

  challenges: FakeChallenge[] = CORRECT_OPTIONS.map(() => ({
    wrongAttempts: 0,
    finished: false,
    revealed: false,
  }));
  failWrites = false;
  requests: string[] = [];

  /** Ana's Personal records, null until the app first asks for them. */
  personal: PersonalRecords | null = null;
  failPersonalLoad = false;
  /** Makes copies fail with this status. */
  refuseCopy: { status: number; detail: unknown } | null = null;
  /** Takes the next copy, then loses the answer on the way back. */
  dropNextCopyAnswer = false;
  copies: Json[] = [];
  private counter = 0;

  async handle(url: string, init: RequestInit = {}): Promise<Response | null> {
    const path = new URL(url, "http://app.test");
    const method = init.method ?? "GET";
    if (path.pathname === "/config.json")
      return json(200, {
        supabaseUrl: "",
        supabasePublishableKey: "sb_publishable_test",
      });
    if (path.pathname === "/auth/v1/token") return this.token(init);
    if (!path.pathname.startsWith("/api/")) return null;
    this.requests.push(`${method} ${path.pathname}${path.search}`);
    const headers = new Headers(init.headers);
    if (!headers.get("Authorization")?.startsWith("Bearer "))
      return json(401, { detail: "Sign in required." });
    const body = init.body ? (JSON.parse(init.body as string) as Json) : {};
    if (method !== "GET" && this.failWrites)
      return json(500, { detail: "The database is down." });
    if (path.pathname.startsWith("/api/personal"))
      return this.routePersonal(method, path, body);
    return this.route(method, path, body);
  }

  private token(init: RequestInit): Response {
    const body = JSON.parse(init.body as string) as Json;
    if (body.password !== TEST_PASSWORD && !body.refresh_token)
      return json(400, { msg: "Invalid login credentials" });
    return json(200, {
      access_token: "access-token",
      refresh_token: "refresh-token",
      expires_in: 3600,
      user: {
        id: ANA.id,
        email: ANA.email,
        user_metadata: { full_name: ANA.name },
      },
    });
  }

  private route(method: string, path: URL, body: Json): Response {
    const parts = path.pathname.split("/").slice(2);
    const [collection, id, child] = parts;
    if (collection === "workspace")
      return json(200, {
        region: this.region,
        baseCurrency: this.baseCurrency,
        loans: this.loans,
        payments: this.payments,
        income: this.income,
      });
    if (collection === "business-settings")
      return this.businessSettings(method, body);
    if (collection === "challenges") return this.challenge(id, body);
    if (collection === "preferences")
      return this.routePreferences(method, body);
    if (collection === "search") return json(200, this.search(path, this));
    if (collection === "profile") return this.routeProfile(method, id, body);
    if (collection === "loans" && child === "payments") {
      const saved = {
        loanId: id,
        ...body,
        ...audit(ANA),
        settledBy: ANA,
        settledAt: NOW,
      };
      this.payments.push(saved);
      return json(201, saved);
    }
    if (collection === "loans" || collection === "income")
      return this.write(this, collection, method, id, body, audit(ANA));
    return json(404, { detail: "Not found." });
  }

  private routePersonal(method: string, path: URL, body: Json): Response {
    const [collection, id, child] = path.pathname.split("/").slice(3);
    if (collection === undefined) return this.openPersonal(method, body);
    const records = this.personal;
    if (collection === "search")
      return json(200, records ? this.search(path, records) : []);
    if (!records) return json(409, { detail: "Open Personal first." });
    if (collection === "reset") {
      this.personal = personalSamples(records.baseCurrency);
      return json(200, this.personal);
    }
    if (collection === "copies") return this.copy(records, body);
    if (collection === "loans" && child === "payments") {
      const saved = { loanId: id, ...body };
      records.payments.push(saved);
      return json(201, saved);
    }
    return this.write(records, collection, method, id, body, {});
  }

  private openPersonal(method: string, body: Json): Response {
    if (method === "GET" && this.failPersonalLoad)
      return json(500, { detail: "The database is down." });
    if (method === "POST")
      this.personal ??= personalSamples(body.baseCurrency as string);
    return json(200, this.personal);
  }

  private copy(records: PersonalRecords, body: Json): Response {
    if (this.refuseCopy)
      return json(this.refuseCopy.status, { detail: this.refuseCopy.detail });
    if (!this.copies.some((copy) => copy.copyId === body.copyId)) {
      if (body.baseCurrency !== records.baseCurrency)
        return json(409, { detail: "The account uses another currency." });
      this.copies.push(body);
      const newIds = new Map<unknown, string>();
      for (const loan of body.loans as Json[]) {
        newIds.set(loan.id, `server-${(this.counter += 1)}`);
        records.loans.push({ ...loan, id: newIds.get(loan.id) });
      }
      for (const payment of body.payments as Json[])
        records.payments.push({
          ...payment,
          loanId: newIds.get(payment.loanId),
        });
      for (const entry of body.income as Json[])
        records.income.push({ ...entry, id: `server-${(this.counter += 1)}` });
    }
    if (this.dropNextCopyAnswer) {
      this.dropNextCopyAnswer = false;
      return json(502);
    }
    return json(204);
  }

  /** The blank settings an existing database starts with. */
  blankSettings(): void {
    this.settings = { ...BLANK_SETTINGS, changedBy: null, changedAt: null };
  }

  private businessSettings(method: string, body: Json): Response {
    if (method === "GET" && this.failSettingsLoad)
      return json(500, { detail: "The database is down." });
    if (method === "PUT") {
      const problems = this.settingsProblems(body);
      if (problems.length > 0) return json(422, { detail: problems });
      this.settings = { ...body, changedBy: ANA, changedAt: NOW };
    }
    return json(200, { settings: this.settings, people: this.people });
  }

  private settingsProblems(body: Json) {
    const rejected = this.rejectNextSettings;
    this.rejectNextSettings = null;
    const fields = rejected
      ? Object.entries(rejected)
      : validateBusinessSettings(body).map((issue) => [
          issue.field,
          issue.code,
        ]);
    return fields.map(([field, msg]) => ({
      loc: ["body", field],
      msg,
      type: "value_error",
    }));
  }

  private routePreferences(method: string, body: Json): Response {
    const failing =
      method === "GET" ? this.failPreferencesLoad : this.failPreferencesSave;
    if (failing) return json(500, { detail: "The database is down." });
    if (method === "GET") return json(200, { preferences: this.preferences });
    this.preferences = { ...this.preferences, ...body };
    return json(200, this.preferences);
  }

  private routeProfile(method: string, child: string | undefined, body: Json) {
    if (this.failProfileLoad && method === "GET")
      return json(500, { detail: "The database is down." });
    if (child === "history")
      return json(200, { entries: this.history, total: this.history.length });
    if (method === "GET") return json(200, this.profile);
    const changes: Json = {};
    for (const field of ["name", "address", "email", "phone"]) {
      if (this.profile[field] !== body[field])
        changes[field] = { from: this.profile[field], to: body[field] };
    }
    if (Object.keys(changes).length === 0) return json(200, this.profile);
    this.profile = { ...body, updatedAt: NOW };
    this.history.unshift({
      id: this.history.length + 1,
      changedAt: NOW,
      changes,
    });
    return json(200, this.profile);
  }

  private challengeEntry(index: number) {
    const state = this.challenges[index];
    return {
      number: index + 1,
      ...state,
      correctOption: state.finished ? CORRECT_OPTIONS[index] : null,
      explanationKey: state.finished
        ? `quest.mastery.${index + 1}.explanation`
        : null,
    };
  }

  /** The same two-attempt rule as the real API, with the same answers. */
  private challenge(id: string | undefined, body: Json): Response {
    if (id === undefined)
      return json(200, {
        challenges: this.challenges.map((_, index) =>
          this.challengeEntry(index),
        ),
      });
    const index = Number(id) - 1;
    const next = this.challenges.findIndex((entry) => !entry.finished);
    if (index !== next && !this.challenges[index]?.finished)
      return json(409, { detail: "Finish the earlier challenges first." });
    const state = this.challenges[index];
    let result = "finished";
    if (!state.finished) {
      if (body.option === CORRECT_OPTIONS[index]) {
        state.finished = true;
        result = "correct";
      } else {
        state.wrongAttempts += 1;
        result = "wrong";
        if (state.wrongAttempts >= 2) {
          state.finished = true;
          state.revealed = true;
          result = "revealed";
        }
      }
    }
    return json(200, { result, challenge: this.challengeEntry(index) });
  }

  private write(
    records: Records,
    collection: string,
    method: string,
    id: string | undefined,
    body: Json,
    stamp: Json,
  ) {
    const list = collection === "loans" ? records.loans : records.income;
    if (method === "DELETE") {
      records.payments = records.payments.filter((item) => item.loanId !== id);
      list.splice(
        list.findIndex((item) => item.id === id),
        1,
      );
      return json(204);
    }
    if (method === "POST") {
      this.counter += 1;
      const created = {
        id: `server-${this.counter}`,
        ...body,
        createdAt: NOW,
        ...stamp,
      };
      list.push(created);
      return json(201, created);
    }
    const index = list.findIndex((item) => item.id === id);
    list[index] = {
      ...list[index],
      ...body,
      ...("changedBy" in stamp && { changedBy: ANA, changedAt: NOW }),
    };
    return json(200, list[index]);
  }

  private search(path: URL, records: Records) {
    const text = (path.searchParams.get("q") ?? "").toLowerCase();
    if (!text) return [];
    const hit = (kind: string, id: unknown, name: unknown) => ({
      kind,
      id,
      name,
    });
    return [
      ...records.loans
        .filter((loan) => String(loan.name).toLowerCase().includes(text))
        .map((loan) => hit("loan", loan.id, loan.name)),
      ...records.income
        .filter((entry) => String(entry.source).toLowerCase().includes(text))
        .map((entry) => hit("income", entry.id, entry.source)),
    ];
  }
}

type Fetch = typeof fetch;

/**
 * Replaces fetch with the fake backend. Anything that is not the backend,
 * such as an exchange-rate request, goes to `other`, or fails as if offline.
 */
export function stubFetch(
  other?: Fetch | ReturnType<typeof vi.fn>,
  backend = new FakeBackend(),
): FakeBackend {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const answer = await backend.handle(url, init);
      if (answer) return answer;
      if (other) return (other as Fetch)(input, init);
      throw new TypeError("offline");
    }),
  );
  return backend;
}

/**
 * A saved session, so a test starts signed in. With no workspace it is a
 * session from before the lock, which adopts the saved one.
 */
export function seedSession(workspace?: "personal" | "business"): void {
  localStorage.setItem(
    "budgify-session",
    JSON.stringify({
      accessToken: "access-token",
      refreshToken: "refresh-token",
      expiresAt: Date.now() + 3_600_000,
      user: { id: ANA.id, email: ANA.email, name: ANA.name },
      ...(workspace && { signInId: "seeded-sign-in", workspace }),
    }),
  );
}
