import type { ApiClientOptions } from "../api/client";
import type { SessionManager } from "./session";

/**
 * API access that belongs to one sign-in. Once another sign-in replaces it, its
 * requests fail without using the new token or ending the new session.
 */
export function apiOptionsFor(
  manager: SessionManager,
  signInId: string | undefined,
  onExpired: () => void,
): ApiClientOptions {
  const isReplaced = () => {
    const now = manager.current();
    return now !== null && now.signInId !== signInId;
  };
  const refuseIfReplaced = () => {
    if (isReplaced()) throw new Error("This sign-in has ended.");
  };
  return {
    getToken: async () => {
      refuseIfReplaced();
      const token = await manager.accessToken();
      refuseIfReplaced();
      return token;
    },
    onSignedOut: (refusedToken) => {
      if (isReplaced()) return;
      const ended =
        refusedToken === undefined
          ? manager.wasRefused(signInId)
          : // A late 401 for an earlier token must not end the current one.
            refusedToken === manager.current()?.accessToken;
      if (ended) onExpired();
    },
  };
}
