**Review of `personal-in-the-cloud` against `main`** (merge base `d31ffc6`)

All findings come from the committed branch diff. There were no staged or unstaged changes.

I found one Important issue. I found no way for one account to read or change another's records through the API, and no secrets in the code I read.

## Important

**1. Retrying a copy after another account has tried it can permanently delete records that were never uploaded**
`/home/runner/work/Budgify/Budgify/shared/api/use-device-copy.ts:76-89` (with `/home/runner/work/Budgify/Budgify/api/routes/personal_copy.py:34`)

The device holds only one `pendingCopy`. A second account reuses its `copyId` and overwrites it. The sequence is:

1. Account A copies. The server commits, but the answer is lost.
2. The device's records then change, for example from a tab still running the old version (the plan's risk table expects these).
3. Account B signs in, tries to copy and fails with a network error or 500. B's pending copy replaces A's.
4. A retries. The payload is rebuilt from the current records under the same `copyId`.
5. The server has already seen `(A, copyId)`, so it returns 204 and adds nothing.
6. The client treats this as success and removes the records in the new `sent`, including the added or edited ones.

This breaks the rule that device records are removed only after the server has them. It needs several conditions together, but the loss is silent.

The comment on line 86 ("whoever retries adds nothing twice") is also wrong. The server keys copies by person, so B does add the records to B's account. The test "keeps the copy's id when another account tries it" checks only the id.

A likely fix is to keep a pending copy per owner, so A always resends exactly what A first sent.

## Nits

1. **Copied records can seem to vanish.** `/home/runner/work/Budgify/Budgify/shared/api/use-records-data.ts:59-73`, called from `/home/runner/work/Budgify/Budgify/src/App.tsx:1795`. After a successful copy the device records are already removed. If `refresh` then fails, or is dropped by a newer change, the error is swallowed. The copied records stay hidden until a reload, with no message.

2. **Reset can race with other writes on Postgres.** `/home/runner/work/Budgify/Budgify/api/routes/personal.py:96-104`.
   - A settlement committing during a reset can make the loan delete hit the foreign key, giving a 500.
   - Two simultaneous resets can each insert samples, leaving them duplicated.
   - Locking the person's workspace row at the start of the reset would serialise resets. Settling needs to take the same lock to close the first race.

3. **Cleanup of old storage matches by id only.** `/home/runner/work/Budgify/Budgify/shared/storage/repository.ts:426-444`. Sample ids such as `personal-grocery` are the same in every store. Removing an untouched sample from IndexedDB also removes an edited one with that id from a divergent localStorage fallback copy. That edited record was never offered or copied.

4. **Base currency does not follow the spec's wording.** `/home/runner/work/Budgify/Budgify/src/App.tsx:1467-1470` and `/home/runner/work/Budgify/Budgify/shared/storage/preferences-memory.ts:14-23`. `personal-workspace.md` says the currency comes from the device's region. The code uses the device's stored base currency, so choosing Colombia with USD creates a USD workspace. This is permanent for the account. Correct either the spec or the code.

5. **Scope: some changes have no line in the plan.** `docs/REVIEW.md` asks for a reason in `plan.md` or a revert for each:
   - `docs/changes/personal-in-the-cloud/ui-check.md`
   - `shared/ui/Dialog.tsx` (new `className` prop)
   - `src/settings/settings.css` (button alignment)
   - the fixes in the test commit `f9fe09e` (`withRecordsData` showing no device records while loading, and the copy-text spacing)

## Limitations

- **Not run:** I ran no tests, checks, builds or browser checks, as instructed. I did not verify the claim in `docs/Status.md` that `check:quick` passes.
- **Never run by the author:** `docs/Status.md` says the end-to-end tests were not run. The manual checklist rows are all "Not run".
- **Database behavior is unverified:** the API tests use SQLite, which ignores `with_for_update`. They prove the logic only. Row locking, Row Level Security and the races in nit 2 need checking against Postgres; I inferred the races from reading the code.
- **Read only in part:** I did not read every test file or end-to-end spec line by line. For the specs I read `spec.md` and `personal-workspace.md`, but not the diffs to the other spec files, `TechStack.md` or the wrap docs.
