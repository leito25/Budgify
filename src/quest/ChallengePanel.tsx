import { useEffect, useRef, useState } from "react";
import {
  CHALLENGE_COUNT,
  OPTION_IDS,
  entryFor,
  isOpenable,
  nextUnfinished,
  score,
  type ChallengeEntry,
  type ChallengeProgress,
  type OptionId,
} from "../../shared/domain/challenges";
import type {
  AnswerOutcome,
  ChallengeState,
} from "../../shared/api/use-challenge-progress";
import type { TranslationKey } from "../../shared/i18n";
import { fill, masteryKey } from "../../shared/i18n/mastery";
import { ProgressBar } from "./ProgressBar";

type Translate = (key: TranslationKey) => string;

interface ChallengePanelProps {
  state: ChallengeState;
  saving: boolean;
  /** The challenge to show. Without one, the next unfinished challenge opens. */
  selected: number | null;
  t: Translate;
  onSelect: (number: number) => void;
  onAnswer: (number: number, option: OptionId) => Promise<AnswerOutcome>;
  onRetry: () => void;
}

interface Feedback {
  icon: string;
  text: TranslationKey;
  tone: "good" | "bad" | "info";
}

function feedbackFor(entry: ChallengeEntry): Feedback {
  if (entry.finished && entry.revealed)
    return { icon: "i", text: "quest.mastery.revealed", tone: "info" };
  if (entry.finished)
    return { icon: "✓", text: "quest.mastery.correct", tone: "good" };
  if (entry.wrongAttempts > 0)
    return { icon: "✗", text: "quest.mastery.wrong", tone: "bad" };
  return { icon: "?", text: "quest.mastery.firstTry", tone: "info" };
}

function stepLabel(finished: boolean, isNext: boolean): TranslationKey {
  if (finished) return "quest.mastery.navFinished";
  return isNext ? "quest.mastery.navCurrent" : "quest.mastery.navLocked";
}

function ChallengeNav({
  progress,
  current,
  t,
  onSelect,
}: {
  progress: ChallengeProgress;
  current: number;
  t: Translate;
  onSelect: (number: number) => void;
}) {
  const next = nextUnfinished(progress);
  return (
    <nav className="mastery-nav" aria-label={t("quest.mastery.navLabel")}>
      {progress.challenges.map(({ number, finished }) => (
        <button
          type="button"
          key={number}
          className={finished ? "mastery-step done" : "mastery-step"}
          aria-label={fill(t(stepLabel(finished, number === next)), {
            number,
          })}
          aria-current={number === current ? "step" : undefined}
          disabled={!isOpenable(progress, number)}
          onClick={() => onSelect(number)}
        >
          {finished ? "✓ " : ""}
          {number}
        </button>
      ))}
    </nav>
  );
}

function OptionList({
  entry,
  disabled,
  t,
  onChoose,
}: {
  entry: ChallengeEntry;
  disabled: boolean;
  t: Translate;
  onChoose: (option: OptionId) => void;
}) {
  return (
    <ul className="mastery-options">
      {OPTION_IDS.map((id) => {
        const isCorrect = entry.correctOption === id;
        return (
          <li key={id}>
            <button
              type="button"
              className={
                isCorrect ? "mastery-option correct" : "mastery-option"
              }
              disabled={disabled}
              onClick={() => onChoose(id)}
            >
              <span className="mastery-letter" aria-hidden="true">
                {id.toUpperCase()}
              </span>
              <span>{t(masteryKey(entry.number, id))}</span>
              {isCorrect && (
                <strong className="mastery-mark">
                  ✓ {t("quest.mastery.correctMark")}
                </strong>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Explanation({
  entry,
  t,
  onSelect,
}: {
  entry: ChallengeEntry;
  t: Translate;
  onSelect: (number: number) => void;
}) {
  return (
    <div className="mastery-explanation">
      <h3>{t("quest.mastery.explanation")}</h3>
      <p>{t(masteryKey(entry.number, "explanation"))}</p>
      {entry.number < CHALLENGE_COUNT && (
        <button
          type="button"
          className="mastery-cta"
          onClick={() => onSelect(entry.number + 1)}
        >
          {t("quest.mastery.next")}
        </button>
      )}
    </div>
  );
}

function useFocusOnChange(value: number) {
  const target = useRef<HTMLHeadingElement>(null);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current !== value) target.current?.focus();
    previous.current = value;
  }, [value]);
  return target;
}

function ChallengeCard({
  entry,
  saving,
  failure,
  t,
  onSelect,
  onChoose,
}: {
  entry: ChallengeEntry;
  saving: boolean;
  failure: TranslationKey | null;
  t: Translate;
  onSelect: (number: number) => void;
  onChoose: (option: OptionId) => void;
}) {
  const heading = useFocusOnChange(entry.number);
  const feedback = feedbackFor(entry);
  return (
    <article className="mastery-card">
      <p className="eyebrow">
        {fill(t("quest.mastery.challengeOf"), {
          number: entry.number,
          total: CHALLENGE_COUNT,
        })}
      </p>
      <h2 tabIndex={-1} ref={heading}>
        {t(masteryKey(entry.number, "question"))}
      </h2>
      <OptionList
        entry={entry}
        disabled={entry.finished || saving}
        t={t}
        onChoose={onChoose}
      />
      <p
        role="status"
        className={`mastery-feedback ${saving ? "info" : feedback.tone}`}
      >
        <span aria-hidden="true">{saving ? "…" : feedback.icon} </span>
        {saving ? t("quest.mastery.saving") : t(feedback.text)}
      </p>
      {failure && (
        <p role="alert" className="mastery-feedback bad">
          <span aria-hidden="true">✗ </span>
          {t(failure)}
        </p>
      )}
      {entry.finished && (
        <Explanation entry={entry} t={t} onSelect={onSelect} />
      )}
    </article>
  );
}

function failureKey(outcome: AnswerOutcome): TranslationKey | null {
  if (outcome.status !== "failed") return null;
  return outcome.unreachable
    ? "quest.mastery.unreachable"
    : "quest.mastery.saveError";
}

function NotReady({
  state,
  t,
  onRetry,
}: {
  state: ChallengeState;
  t: Translate;
  onRetry: () => void;
}) {
  return (
    <section className="mastery-panel">
      <h2>{t("quest.mastery.title")}</h2>
      {state.status === "error" ? (
        <>
          <p role="alert">{t("quest.mastery.loadError")}</p>
          <button type="button" className="button secondary" onClick={onRetry}>
            {t("quest.mastery.retry")}
          </button>
        </>
      ) : (
        <p role="status">{t("quest.mastery.loading")}</p>
      )}
    </section>
  );
}

export function ChallengePanel(props: ChallengePanelProps) {
  const { state, saving, selected, t, onSelect, onAnswer, onRetry } = props;
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const next = state.status === "ready" ? nextUnfinished(state.progress) : null;
  const unpinned = state.status === "ready" && selected === null;
  useEffect(() => {
    // Pin the opening challenge, so it stays on screen once it is finished.
    if (unpinned) onSelect(next ?? 1);
  }, [unpinned, next, onSelect]);
  if (state.status !== "ready")
    return <NotReady state={state} t={t} onRetry={onRetry} />;

  const { progress } = state;
  const wanted = selected ?? nextUnfinished(progress) ?? 1;
  const entry = entryFor(progress, isOpenable(progress, wanted) ? wanted : 1);
  const select = (number: number) => {
    setFailure(null);
    onSelect(number);
  };
  const choose = async (option: OptionId) => {
    if (!entry) return;
    setFailure(null);
    setFailure(failureKey(await onAnswer(entry.number, option)));
  };
  const finished = score(progress);
  return (
    <section className="mastery-panel" aria-labelledby="mastery-title">
      <h2 id="mastery-title">{t("quest.mastery.title")}</h2>
      <p className="muted">{t("quest.mastery.intro")}</p>
      <ProgressBar count={finished} t={t} />
      <ChallengeNav
        progress={progress}
        current={entry?.number ?? 1}
        t={t}
        onSelect={select}
      />
      {entry && (
        <ChallengeCard
          entry={entry}
          saving={saving}
          failure={failure}
          t={t}
          onSelect={select}
          onChoose={(option) => void choose(option)}
        />
      )}
      {finished === CHALLENGE_COUNT && (
        <p className="muted">{t("quest.mastery.allDone")}</p>
      )}
    </section>
  );
}
