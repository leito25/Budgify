import type { ReactNode } from "react";
import {
  CHALLENGE_COUNT,
  ctaState,
  currentLevel,
  nextUnfinished,
  score,
} from "../../shared/domain/challenges";
import type { ChallengeState } from "../../shared/api/use-challenge-progress";
import type { TranslationKey } from "../../shared/i18n";
import { fill } from "../../shared/i18n/mastery";

const CTA_LABELS = {
  start: "quest.mastery.cta.start",
  continue: "quest.mastery.cta.continue",
  review: "quest.mastery.cta.review",
} as const satisfies Record<string, TranslationKey>;

interface ScoreWidgetProps {
  state: ChallengeState;
  t: (key: TranslationKey) => string;
  /** Opens the Money Mastery tab at this challenge. */
  onOpen: (number: number) => void;
  onRetry: () => void;
}

function Body({ state, t, onOpen, onRetry }: ScoreWidgetProps): ReactNode {
  if (state.status === "error")
    return (
      <>
        <p className="muted small">{t("quest.mastery.loadError")}</p>
        <button type="button" className="button secondary" onClick={onRetry}>
          {t("quest.mastery.retry")}
        </button>
      </>
    );
  if (state.status !== "ready")
    return <p className="muted small">{t("quest.mastery.loading")}</p>;
  const finished = score(state.progress);
  const level = currentLevel(state.progress);
  return (
    <>
      <span className="mastery-widget-level">
        {finished === CHALLENGE_COUNT
          ? fill(t("quest.mastery.levelComplete"), { number: level })
          : fill(t("quest.mastery.widgetLevel"), { level })}
      </span>
      <strong className="mastery-score">
        {fill(t("quest.mastery.count"), { count: finished })}
      </strong>
      <button
        type="button"
        className="mastery-cta"
        onClick={() => onOpen(nextUnfinished(state.progress) ?? 1)}
      >
        {t(CTA_LABELS[ctaState(state.progress)])}
      </button>
    </>
  );
}

export function ScoreWidget(props: ScoreWidgetProps) {
  return (
    <section className="mastery-widget" aria-labelledby="mastery-widget-title">
      <p className="eyebrow" id="mastery-widget-title">
        {props.t("quest.mastery.widgetTitle")}
      </p>
      <Body {...props} />
    </section>
  );
}
