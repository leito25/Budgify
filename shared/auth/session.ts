import type { WorkspaceMode } from "../domain/types";
import { makeId } from "../ids";
import type { AuthConfig } from "./config";
import {
  InvalidCredentialsError,
  refreshSession,
  signInWithPassword,
  type Session,
} from "./supabase-auth";

const SESSION_KEY = "budgify-session";
const REFRESH_MARGIN_MS = 60_000;

export class SignedOutError extends Error {
  constructor() {
    super("Sign in required.");
    this.name = "SignedOutError";
  }
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  const session = value as Partial<Session>;
  return (
    typeof session.accessToken === "string" &&
    typeof session.refreshToken === "string" &&
    typeof session.expiresAt === "number" &&
    typeof session.user?.id === "string" &&
    typeof session.user.email === "string"
  );
}

function parseSaved(raw: string | null): Session | null {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * True while the saved record still holds the token a refresh started from. A
 * workspace switch changes the sign-in id but keeps it.
 */
function sameTokens(first: Session, second: Session): boolean {
  return first.refreshToken === second.refreshToken;
}

/** Keeps the signed-in session, restores it after a reload and refreshes its token. */
export class SessionManager {
  private session: Session | null = null;
  private raw: string | null = null;
  /** True while storage refuses writes, so this page's copy is the only one. */
  private unsaved = false;
  private refusedSignIn: { signInId?: string } | null = null;
  private refreshing: { from: Session; result: Promise<Session> } | null = null;

  constructor(
    private readonly config: AuthConfig,
    private readonly clock: () => number = Date.now,
  ) {
    this.current();
  }

  /** The session as saved now, which another tab may have changed. */
  current(): Session | null {
    if (this.unsaved) return this.session;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw !== this.raw) {
        this.raw = raw;
        this.session = parseSaved(raw);
      }
    } catch {
      // The session still works for this page when storage is unavailable.
    }
    return this.session;
  }

  async signIn(email: string, password: string): Promise<Session> {
    const session = await signInWithPassword(
      this.config,
      email,
      password,
      this.clock(),
    );
    const signedIn = { ...session, signInId: makeId() };
    this.save(signedIn);
    return signedIn;
  }

  signOut(): void {
    this.save(null);
  }

  /** True when the server ended this sign-in, rather than the person. */
  wasRefused(signInId: string | undefined): boolean {
    return (
      this.refusedSignIn !== null && this.refusedSignIn.signInId === signInId
    );
  }

  /** Locks this sign-in to a workspace. Refused once one is set. */
  chooseWorkspace(workspace: WorkspaceMode): boolean {
    const session = this.current();
    if (!session || session.workspace) return false;
    this.save({ ...session, workspace });
    return true;
  }

  /**
   * Locks the session to another workspace. The new sign-in id makes work
   * started before the switch count as stale.
   */
  switchWorkspace(workspace: WorkspaceMode): void {
    const session = this.current();
    if (session) this.save({ ...session, signInId: makeId(), workspace });
  }

  /** A session saved before the lock gets a sign-in id, and no workspace. */
  adoptLegacySession(): void {
    const session = this.current();
    if (session && !session.signInId)
      this.save({ ...session, signInId: makeId() });
  }

  /** Asks for the workspace again, when the account has none saved. */
  releaseWorkspace(): void {
    const session = this.current();
    if (session)
      this.save({ ...session, signInId: makeId(), workspace: undefined });
  }

  /** Reports sessions saved by other tabs. Returns the unsubscribe function. */
  subscribe(listener: (session: Session | null) => void): () => void {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_KEY || event.key === null)
        listener(this.current());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }

  /** The saved session with a fresh token, or null when there is none to restore. */
  async restore(): Promise<Session | null> {
    if (!this.current()) return null;
    try {
      await this.accessToken();
    } catch (error) {
      if (error instanceof SignedOutError) return null;
      // No connection: keep the session and let the next request report it.
    }
    return this.current();
  }

  /** A token that is valid now. Throws SignedOutError when the session cannot continue. */
  async accessToken(): Promise<string> {
    const session = this.current();
    if (!session) throw new SignedOutError();
    if (session.expiresAt - this.clock() > REFRESH_MARGIN_MS)
      return session.accessToken;
    return (await this.refresh(session)).accessToken;
  }

  private refresh(session: Session): Promise<Session> {
    if (this.refreshing && sameTokens(this.refreshing.from, session))
      return this.refreshing.result;
    const result: Promise<Session> = refreshSession(
      this.config,
      session.refreshToken,
      this.clock(),
    )
      .then((next) => this.applyRefreshed(session, next))
      .catch((error: unknown) => {
        if (error instanceof InvalidCredentialsError) {
          // Only the session that was refused ends; a newer one carries on.
          const now = this.current();
          if (now && !sameTokens(now, session)) return now;
          this.refusedSignIn = { signInId: (now ?? session).signInId };
          this.save(null);
          throw new SignedOutError();
        }
        throw error;
      })
      .finally(() => {
        if (this.refreshing?.result === result) this.refreshing = null;
      });
    this.refreshing = { from: session, result };
    return result;
  }

  /** Keeps a refreshed token only when the session it was started from is still saved. */
  private applyRefreshed(started: Session, next: Session): Session {
    const now = this.current();
    // Signed out while the refresh ran: drop its result.
    if (!now) throw new SignedOutError();
    if (!sameTokens(now, started)) return now;
    const refreshed = {
      ...next,
      signInId: now.signInId,
      workspace: now.workspace,
    };
    this.save(refreshed);
    return refreshed;
  }

  private save(session: Session | null): void {
    this.session = session;
    const raw = session ? JSON.stringify(session) : null;
    try {
      if (raw) localStorage.setItem(SESSION_KEY, raw);
      else localStorage.removeItem(SESSION_KEY);
      this.raw = raw;
      this.unsaved = false;
    } catch {
      this.unsaved = true;
    }
  }
}
