import {
  levels,
  type ChallengeProgress,
  type Level,
  type PathState,
} from "../../shared/domain/challenges";
import type { TranslationKey } from "../../shared/i18n";
import { fill } from "../../shared/i18n/mastery";

type Translate = (key: TranslationKey) => string;

const STEP_LABELS = {
  completed: "quest.mastery.navFinished",
  current: "quest.mastery.navCurrent",
  locked: "quest.mastery.navLocked",
} as const satisfies Record<PathState, TranslationKey>;

const MILESTONE_LABELS = {
  completed: "quest.mastery.levelComplete",
  current: "quest.mastery.levelCurrent",
  locked: "quest.mastery.levelLocked",
} as const satisfies Record<PathState, TranslationKey>;

/** A check, a play triangle and a padlock, so no state relies on color. */
const ICONS: Record<PathState, string> = {
  completed: "M5 12.5l4.5 4.5L19 7.5",
  current: "M8 5l11 7-11 7z",
  locked: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
};

function StateIcon({ state }: { state: PathState }) {
  return (
    <svg
      className="mastery-icon"
      data-icon={state}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICONS[state]} />
    </svg>
  );
}

interface PathProps {
  /** The challenge on screen. */
  shown: number;
  t: Translate;
  onSelect: (number: number) => void;
}

function LevelSection({
  level,
  shown,
  t,
  onSelect,
}: PathProps & { level: Level }) {
  const headingId = `mastery-level-${level.number}`;
  return (
    <section
      className={`mastery-level ${level.state}`}
      aria-labelledby={headingId}
    >
      <h2 id={headingId}>
        {fill(t("quest.mastery.levelLabel"), { number: level.number })}
      </h2>
      <p className="mastery-milestone">
        <StateIcon state={level.state} />
        {fill(t(MILESTONE_LABELS[level.state]), { number: level.number })}
      </p>
      <ol className="mastery-steps">
        {level.steps.map(({ number, state }) => (
          <li key={number}>
            {/* aria-disabled rather than disabled, so Tab still reaches it. */}
            <button
              type="button"
              className={`mastery-step ${state}`}
              aria-label={fill(t(STEP_LABELS[state]), { number })}
              aria-current={number === shown ? "step" : undefined}
              aria-disabled={state === "locked" || undefined}
              onClick={() => state !== "locked" && onSelect(number)}
            >
              <StateIcon state={state} />
              <span>{number}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function MasteryPath({
  progress,
  ...props
}: PathProps & { progress: ChallengeProgress }) {
  return (
    <nav
      className="mastery-path"
      aria-label={props.t("quest.mastery.navLabel")}
    >
      {levels(progress).map((level) => (
        <LevelSection key={level.number} level={level} {...props} />
      ))}
    </nav>
  );
}
