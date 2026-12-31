import { SignedOutError } from "../auth/session";
import { servicePath } from "../native/service-url";

export class ApiError extends Error {
  /** The server's message for each field it refused, by field name. */
  readonly fieldErrors: Record<string, string>;

  constructor(
    message: string,
    readonly status: number | null,
    /** The server's own `detail`, when it sent one that is not a plain message. */
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.fieldErrors = fieldErrorsFrom(detail);
  }
}

export interface ApiClientOptions {
  /** A token that is valid now, or a SignedOutError. */
  getToken: () => Promise<string>;
  /**
   * Called when the server refuses the sign-in, so the app can sign out. It gets
   * the token the server refused, so a late answer can't end a newer session.
   */
  onSignedOut: (refusedToken?: string) => void;
}

/** The API names each field at fault as `loc: ["body", "<field>"]`. */
function fieldErrorsFrom(detail: unknown): Record<string, string> {
  if (!Array.isArray(detail)) return {};
  const errors: Record<string, string> = {};
  for (const item of detail as { loc?: unknown[]; msg?: unknown }[]) {
    const field = item.loc?.at(-1);
    if (typeof field === "string" && typeof item.msg === "string")
      errors[field] ??= item.msg.replace(/^Value error, /, "");
  }
  return errors;
}

async function failure(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  const detail =
    typeof body === "object" && body !== null && "detail" in body
      ? (body as { detail: unknown }).detail
      : null;
  if (typeof detail === "string") return new ApiError(detail, response.status);
  return new ApiError(
    `The server answered ${response.status}.`,
    response.status,
    detail,
  );
}

export class ApiClient {
  private readonly pendingWrites = new Set<Promise<unknown>>();

  constructor(private readonly options: ApiClientOptions) {}

  request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const answer = this.send<T>(method, path, body);
    if (method !== "GET") this.track(answer);
    return answer;
  }

  /** Resolves once every save under way has succeeded or failed. */
  async whenSaved(): Promise<void> {
    await Promise.allSettled(this.pendingWrites);
  }

  private track(write: Promise<unknown>): void {
    this.pendingWrites.add(write);
    const done = () => void this.pendingWrites.delete(write);
    void write.then(done, done);
  }

  private async send<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const token = await this.token();
    let response: Response;
    try {
      response = await fetch(servicePath(path), {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("The server could not be reached.", null);
    }
    if (response.status === 401) {
      this.options.onSignedOut(token);
      throw new ApiError("Sign in required.", 401);
    }
    if (!response.ok) throw await failure(response);
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  private async token(): Promise<string> {
    try {
      return await this.options.getToken();
    } catch (error) {
      if (error instanceof SignedOutError) {
        this.options.onSignedOut();
        throw new ApiError("Sign in required.", 401);
      }
      throw new ApiError("The server could not be reached.", null);
    }
  }
}
