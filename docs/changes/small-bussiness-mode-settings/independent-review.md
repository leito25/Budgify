Findings:

Important: [SettingsPage.tsx](/E:/Projects/MyBudgetApp/budgify-small-bussiness-mode-settings/src/settings/SettingsPage.tsx:66) overwrites the draft when a save completes, even if the person edited fields while that save was pending. It also has no in-flight save guard, so a submitted save can race with later edits or another save. The server reply must not replace fields that changed after the original submission.

Nits:

- None.
