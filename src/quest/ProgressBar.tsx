import { CHALLENGE_COUNT } from "../../shared/domain/challenges";
import type { TranslationKey } from "../../shared/i18n";
import { fill } from "../../shared/i18n/mastery";

interface ProgressBarProps {
  count: number;
  compact?: boolean;
  t: (key: TranslationKey) => string;
}

/** The Crisis to Success bar. The end labels and the count are always text. */
export function ProgressBar({ count, compact, t }: ProgressBarProps) {
  const percent = (count / CHALLENGE_COUNT) * 100;
  return (
    <div className={compact ? "mastery-bar compact" : "mastery-bar"}>
      <div
        className="mastery-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={CHALLENGE_COUNT}
        aria-valuenow={count}
        aria-label={fill(t("quest.mastery.barLabel"), { count })}
      >
        <span
          className="mastery-cover"
          style={{ width: `${100 - percent}%` }}
        />
      </div>
      <div className="mastery-ends">
        <span>{t("quest.mastery.crisis")}</span>
        <strong className="mastery-count">
          {fill(t("quest.mastery.count"), { count })}
        </strong>
        <span>{t("quest.mastery.success")}</span>
      </div>
    </div>
  );
}
