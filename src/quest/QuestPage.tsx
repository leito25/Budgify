import { formatDisplayMoney } from "../../shared/domain/editor-currency";
import { localeFor, type TranslationKey } from "../../shared/i18n";
import type { AppState } from "../../shared/storage/model";
import { Metric } from "../../shared/components/Metric";
import { createGameProgress, createGameScenario, getGameScore } from "./engine";

export function QuestPage({
  state,
  onChoice,
  onRestart,
  t,
}: {
  state: AppState;
  onChoice: (choice: string) => void;
  onRestart: () => void;
  t: (key: TranslationKey) => string;
}) {
  const progress =
    state.gameProgress[state.activeMode] ??
    createGameProgress(state.activeMode);
  const scenario = createGameScenario(state.activeMode);
  const locale = localeFor(
    state.language,
    state.workspaces[state.activeMode].displayCurrency,
  );
  const choices: { id: string; label: TranslationKey }[] = [
    { id: "pay_high_interest", label: "quest.payHigh" },
    { id: "avoid_installment", label: "quest.avoidInstallment" },
    { id: "build_buffer", label: "quest.buildBuffer" },
    { id: "unnecessary_installment", label: "quest.unnecessary" },
  ];
  const complete = progress.month > scenario.months;
  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {t(
              state.activeMode === "personal"
                ? "workspace.personal"
                : "workspace.business",
            )}
          </p>
          <h1>{t("quest.title")}</h1>
          <p className="muted">{t("quest.notice")}</p>
        </div>
        <button type="button" className="button secondary" onClick={onRestart}>
          {t("quest.restart")}
        </button>
      </div>
      <div className="metric-grid four">
        <Metric
          label={t("quest.cash")}
          value={formatDisplayMoney(
            progress.cashMinor,
            state,
            state.workspaces[state.activeMode],
            locale,
          )}
        />
        <Metric
          label={t("quest.debt")}
          value={formatDisplayMoney(
            progress.debtMinor,
            state,
            state.workspaces[state.activeMode],
            locale,
          )}
        />
        <Metric
          label={t("quest.buffer")}
          value={formatDisplayMoney(
            progress.bufferMinor,
            state,
            state.workspaces[state.activeMode],
            locale,
          )}
        />
        <Metric
          label={t("quest.score")}
          value={formatDisplayMoney(
            getGameScore(progress),
            state,
            state.workspaces[state.activeMode],
            locale,
          )}
        />
      </div>
      <div className="quest-card">
        <p className="eyebrow">
          {complete
            ? t("quest.challenge")
            : t("quest.month")
                .replace("{month}", String(progress.month))
                .replace("{total}", String(scenario.months))}
        </p>
        <h2>{complete ? t("quest.title") : t("dashboard.tips")}</h2>
        {!complete && (
          <div className="choice-grid">
            {choices.map((choice) => (
              <button
                type="button"
                className="choice-card"
                key={choice.id}
                onClick={() => onChoice(choice.id)}
              >
                {t(choice.label)}
              </button>
            ))}
          </div>
        )}
        <div className="challenge-list">
          <h3>{t("quest.challenge")}</h3>
          {scenario.challenges.map((challenge, index) => (
            <span
              className={
                progress.completedChallengeIds.includes(challenge)
                  ? "challenge done"
                  : "challenge"
              }
              key={challenge}
            >
              {progress.completedChallengeIds.includes(challenge)
                ? "✓"
                : index + 1}{" "}
              {challenge
                .replace(`${state.activeMode}-`, "")
                .replaceAll("-", " ")}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
