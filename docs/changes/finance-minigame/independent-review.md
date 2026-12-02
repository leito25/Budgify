# Independent Review

## Important

1. **A delayed 401 can sign out a newly signed-in session.**  
   `shared/api/client.ts` passes the refused token to `onSignedOut()`, but the application must verify that token against the currently active token before signing out. Otherwise, a stale request from an older session can end a newer sign-in.

2. **Search results survive a workspace or session change.**  
   `shared/search/SearchBox.tsx` discards answers only when superseded by newer text or when its component instance is replaced. A search promise can still expose stale workspace or person results if the request's original context changes without its text changing.
