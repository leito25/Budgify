import type { LoanStatus } from "../domain/types";

export function statusBadge(status: LoanStatus, label: string) {
  const css =
    status === "Overdue"
      ? "overdue"
      : status === "Paid"
        ? "paid"
        : status === "In grace"
          ? "grace"
          : "active";
  const symbol =
    status === "Overdue"
      ? "!"
      : status === "Paid"
        ? "✓"
        : status === "In grace"
          ? "◷"
          : "•";
  return (
    <span className={`status-badge ${css}`}>
      <span aria-hidden="true">{symbol}</span>
      {label}
    </span>
  );
}
