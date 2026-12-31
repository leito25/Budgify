import { useCallback, useEffect, useMemo, useState } from "react";
import {
  buildCopy,
  countedRecords,
  dropUntouchedSamples,
  hasRecords,
  removeCopied,
  type PendingCopy,
} from "../domain/device-records";
import { getCachedExchangeRate } from "../domain/exchange-rates";
import type { Currency, Workspace } from "../domain/types";
import { useLiveExchangeRate } from "../hooks/use-live-exchange-rate";
import { makeId } from "../ids";
import type { AppState } from "../storage/model";
import type { StorageRepository } from "../storage/repository";
import { ApiError } from "./client";
import type { PersonalStore } from "./records-store";

export interface DeviceCopySources {
  repository: StorageRepository | null;
  /** The saved device state, without the account's records over it. */
  device: AppState | null;
  accountId: string | null;
  /** Null until the account's Personal records have loaded. */
  accountCurrency: Currency | null;
  store: PersonalStore | null;
  /** All four must be stable, and `isCurrent` false once the sign-in changed. */
  isCurrent: () => boolean;
  writeLocal: (update: (current: AppState) => AppState) => Promise<unknown>;
  onSaved: (state: AppState) => void;
  onCopied: () => void;
}

export interface CopyFailure {
  /** The record the server would not accept, if it named one. */
  record?: string;
}

export interface DeviceCopy {
  /** How many records can be copied; null when there are none. */
  counts: { loans: number; income: number } | null;
  conversion: { from: Currency; to: Currency } | null;
  /** False while there is no exchange rate to convert with. */
  available: boolean;
  /** Whether to ask now, as after sign-in. */
  offered: boolean;
  copying: boolean;
  failure: CopyFailure | null;
  copy: () => void;
  /** **Not now**: this device does not ask again. */
  close: () => void;
}

/** Refusals that mean the server did not and will not take this copy. */
const REFUSED = [400, 409, 413, 422];

function refusedRecord(
  error: unknown,
  { payload }: PendingCopy,
): string | undefined {
  if (!(error instanceof ApiError) || !Array.isArray(error.detail)) return;
  const [, list, index] = (error.detail[0] as { loc?: unknown[] }).loc ?? [];
  if (typeof index !== "number") return;
  if (list === "loans") return payload.loans[index]?.name;
  if (list === "income") return payload.income[index]?.source;
  const loanId = payload.payments[index]?.loanId;
  return payload.loans.find((loan) => loan.id === loanId)?.name;
}

/** The state with a copy ready to send, keeping one this account already saved. */
function withPendingCopy(
  state: AppState,
  owner: string,
  currency: Currency,
): AppState {
  // Sent again as it was: the server may already hold it under this id.
  if (state.pendingCopies?.[owner]) return state;
  const sent = countedRecords(state.workspaces.personal);
  const rate = getCachedExchangeRate(
    state.exchangeRateCache,
    sent.baseCurrency,
    currency,
  );
  if (!hasRecords(sent) || rate === null) return state;
  const payload = buildCopy(sent, { copyId: makeId(), currency, rate });
  const pendingCopies = { ...state.pendingCopies, [owner]: { sent, payload } };
  return { ...state, pendingCopies };
}

function withoutPendingCopy(
  state: AppState,
  owner: string,
  { payload }: PendingCopy,
): AppState {
  if (state.pendingCopies?.[owner]?.payload.copyId !== payload.copyId)
    return state;
  const pendingCopies = { ...state.pendingCopies };
  delete pendingCopies[owner];
  return { ...state, pendingCopies };
}

function withPersonal(state: AppState, personal: Workspace): AppState {
  return { ...state, workspaces: { ...state.workspaces, personal } };
}

/** The state once the server has this account's copy. */
function withCopied(
  state: AppState,
  owner: string,
  pending: PendingCopy,
): AppState {
  const personal = removeCopied(state.workspaces.personal, pending.sent);
  const next = withPersonal(
    withoutPendingCopy(state, owner, pending),
    personal,
  );
  // With nothing left to copy, no saved attempt is needed.
  if (!hasRecords(countedRecords(personal))) delete next.pendingCopies;
  return next;
}

const recordCount = ({ loans, income }: Workspace) =>
  loans.length + income.length;

/** Untouched samples leave the device once the account's records are there. */
function useDroppedSamples({
  repository,
  device,
  accountCurrency,
  isCurrent,
  onSaved,
}: DeviceCopySources): void {
  const personal = device?.workspaces.personal;
  const stale =
    accountCurrency !== null &&
    personal !== undefined &&
    recordCount(dropUntouchedSamples(personal)) < recordCount(personal);

  useEffect(() => {
    if (!stale || !repository) return;
    repository
      .removePersonalRecords((current) =>
        isCurrent()
          ? withPersonal(
              current,
              dropUntouchedSamples(current.workspaces.personal),
            )
          : current,
      )
      .then(onSaved)
      // They stay until the next load.
      .catch(() => undefined);
  }, [stale, repository, isCurrent, onSaved]);
}

interface Attempt {
  store: PersonalStore;
  copying: boolean;
  failure: CopyFailure | null;
}

function useCopyAttempt(sources: DeviceCopySources) {
  const { repository, accountId, accountCurrency, store } = sources;
  const { isCurrent, onSaved, onCopied } = sources;
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const mine = attempt && attempt.store === store ? attempt : null;

  async function send(to: PersonalStore, owner: string, currency: Currency) {
    if (!repository) return;
    // Saved before it is sent, so a lost answer is retried with the same copy.
    const ready = await repository.update((current) =>
      isCurrent() ? withPendingCopy(current, owner, currency) : current,
    );
    onSaved(ready);
    const pending = ready.pendingCopies?.[owner];
    if (!isCurrent() || !pending) return;
    try {
      await to.copy(pending.payload);
    } catch (error) {
      if (!(error instanceof ApiError) || !REFUSED.includes(error.status ?? 0))
        throw error;
      if (!isCurrent()) return;
      onSaved(
        await repository.update((current) =>
          withoutPendingCopy(current, owner, pending),
        ),
      );
      throw new ApiError(error.message, error.status, {
        record: refusedRecord(error, pending),
      });
    }
    if (!isCurrent()) return;
    onSaved(
      await repository.removePersonalRecords((current) =>
        isCurrent() ? withCopied(current, owner, pending) : current,
      ),
    );
    onCopied();
  }

  function copy() {
    if (!store || !accountId || !accountCurrency || mine?.copying) return;
    const finish = (failure: CopyFailure | null) => {
      if (isCurrent()) setAttempt({ store, copying: false, failure });
    };
    setAttempt({ store, copying: true, failure: null });
    send(store, accountId, accountCurrency).then(
      () => finish(null),
      (error: unknown) => {
        const detail = error instanceof ApiError ? error.detail : null;
        finish({ record: (detail as CopyFailure | null)?.record });
      },
    );
  }

  return {
    copying: mine?.copying ?? false,
    failure: mine?.failure ?? null,
    copy,
  };
}

const ignoreError = () => undefined;

/** A copy already saved can be sent again as it is. */
function canResend(
  state: AppState | null,
  accountId: string | null,
  currency: Currency | null,
): boolean {
  const saved = accountId ? state?.pendingCopies?.[accountId] : undefined;
  return saved?.payload.baseCurrency === currency;
}

/** Keeps a rate between the two currencies; false while there is none. */
function useConversionRate(
  from: Currency | null,
  to: Currency | null,
  { device, writeLocal }: DeviceCopySources,
): boolean {
  useLiveExchangeRate(from, to, writeLocal, ignoreError);
  if (!from || !to) return true;
  return getCachedExchangeRate(device!.exchangeRateCache, from, to) !== null;
}

/** The device's records that could be copied, and the rate they would need. */
function useCopyableRecords(sources: DeviceCopySources) {
  const { device, accountId, accountCurrency } = sources;
  const personal = device?.workspaces.personal;
  const records = useMemo(
    () => (personal ? countedRecords(personal) : null),
    [personal],
  );
  const found =
    accountCurrency && records && hasRecords(records) ? records : null;
  const conversion =
    found && found.baseCurrency !== accountCurrency
      ? { from: found.baseCurrency, to: accountCurrency! }
      : null;
  const hasRate = useConversionRate(
    conversion?.from ?? null,
    conversion?.to ?? null,
    sources,
  );
  return {
    counts: found
      ? { loans: found.loans.length, income: found.income.length }
      : null,
    conversion,
    available: hasRate || canResend(device, accountId, accountCurrency),
  };
}

/** Offers to copy what earlier versions saved on this device to the account. */
export function useDeviceCopy(sources: DeviceCopySources): DeviceCopy {
  const { repository, device, onSaved } = sources;
  const [dismissed, setDismissed] = useState(false);
  useDroppedSamples(sources);
  const attempt = useCopyAttempt(sources);
  const copyable = useCopyableRecords(sources);

  const close = useCallback(() => {
    setDismissed(true);
    repository
      ?.update((current) => ({ ...current, copyOfferClosed: true }))
      .then(onSaved)
      // It closes for now, and asks again next time.
      .catch(() => undefined);
  }, [repository, onSaved]);

  return {
    ...copyable,
    offered: copyable.counts !== null && !dismissed && !device?.copyOfferClosed,
    ...attempt,
    close,
  };
}
