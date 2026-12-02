import { SignedOutError } from "../auth/session";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    /** The server's message for each field it refused, by field name. */
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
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

interface Failure {
  message: string;
  fieldErrors: Record<string, string>;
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

async function failureFrom(response: Response): Promise<Failure> {
  const body: unknown = await response.json().catch(() => null);
  const detail =
    typeof body === "object" && body !== null && "detail" in body
      ? (body as { detail: unknown }).detail
      : null;
  return {
    message:
      typeof detail === "string"
        ? detail
        : `The server answered ${response.status}.`,
    fieldErrors: fieldErrorsFrom(detail),
  };
}

export class ApiClient {
  constructor(private readonly options: ApiClientOptions) {}

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await this.token();
    let response: Response;
    try {
      response = await fetch(path, {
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
    if (!response.ok) {
      const failure = await failureFrom(response);
      throw new ApiError(failure.message, response.status, failure.fieldErrors);
    }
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
