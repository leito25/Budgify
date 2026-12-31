import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const sharedDir = join(root, "shared");
const srcDir = join(root, "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|css)$/.test(name) ? [path] : [];
  });
}

function relativeImports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/(?:from|import)\s*["'](\.[^"']*)["']/g)].map(
    (match) => resolve(dirname(file), match[1]),
  );
}

function isInside(path: string, dir: string): boolean {
  return path === dir || path.startsWith(dir + sep);
}

describe("frontend layout", () => {
  it("keeps reusable code in shared/ and only the app shell and features in src/", () => {
    const allowed = [
      "App.tsx",
      "auth",
      "business-settings",
      "main.tsx",
      "personal",
      "quest",
      "reports",
      "settings",
    ];
    expect(readdirSync(srcDir).sort()).toEqual(allowed);
  });

  it("never imports from src/ inside shared/", () => {
    const offenders = sourceFiles(sharedDir).flatMap((file) =>
      relativeImports(file)
        .filter((target) => isInside(target, srcDir))
        .map(
          (target) => `${relative(root, file)} -> ${relative(root, target)}`,
        ),
    );
    expect(offenders).toEqual([]);
  });

  it("resolves every relative import in shared/ to a file inside shared/", () => {
    const outside = sourceFiles(sharedDir).flatMap((file) =>
      relativeImports(file)
        .filter((target) => !isInside(target, sharedDir))
        .map(
          (target) => `${relative(root, file)} -> ${relative(root, target)}`,
        ),
    );
    expect(outside).toEqual([]);
  });

  it("has the shared areas that feature code imports", () => {
    for (const area of ["domain", "storage", "api", "auth", "ui", "i18n"]) {
      expect(existsSync(join(sharedDir, area))).toBe(true);
    }
  });
});
