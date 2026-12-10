import type { WorkspaceMode } from "../domain/types";
import type { TranslationKey } from "../i18n";

/** Names the locked workspace. It is text, not a control. */
export function WorkspaceIndicator({
  workspace,
  t,
}: {
  workspace: WorkspaceMode;
  t: (key: TranslationKey) => string;
}) {
  const hint = t("workspace.switchHint");
  return (
    <p className="workspace-indicator" title={hint}>
      <span className="sr-only">{t("signin.mode")}: </span>
      <span className="workspace-name">{t(`workspace.${workspace}`)}</span>
      <span className="workspace-hint sr-only">{hint}</span>
    </p>
  );
}
