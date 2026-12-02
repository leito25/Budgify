import type { TranslationKey } from "./index";

export type MasteryPart = "question" | "a" | "b" | "c" | "d" | "explanation";

export function masteryKey(number: number, part: MasteryPart): TranslationKey {
  return `quest.mastery.${number}.${part}` as TranslationKey;
}

/** Fills {name} placeholders in a translated label. */
export function fill(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}
