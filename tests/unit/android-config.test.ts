import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import config from "../../capacitor.config";

const main = resolve(__dirname, "../../android/app/src/main");
const read = (path: string) => readFileSync(resolve(main, path), "utf8");
const manifest = read("AndroidManifest.xml");

describe("Android configuration", () => {
  it("bundles the screens under Budgify's application ID", () => {
    expect(config.appId).toBe("com.budgify.app");
    expect(config.webDir).toBe("dist");
    expect(config.server).toBeUndefined();
  });

  it("turns off backup, device transfer and cleartext traffic", () => {
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain('android:fullBackupContent="false"');
    expect(manifest).toContain(
      'android:dataExtractionRules="@xml/data_extraction_rules"',
    );
    expect(manifest).toContain('android:usesCleartextTraffic="false"');
    const rules = read("res/xml/data_extraction_rules.xml");
    for (const section of ["cloud-backup", "device-transfer"]) {
      const body = rules.split(`<${section}>`)[1].split(`</${section}>`)[0];
      for (const domain of ["root", "file", "database", "sharedpref"])
        expect(body).toContain(`<exclude domain="${domain}" path="." />`);
    }
  });

  it("removes the exact-alarm permission", () => {
    expect(manifest).toMatch(
      /android\.permission\.SCHEDULE_EXACT_ALARM"\s+tools:node="remove"/,
    );
  });

  it("shares only exported files", () => {
    const paths = read("res/xml/file_paths.xml");

    expect(paths).toContain('<cache-path name="exports" path="exports/" />');
    expect(paths).not.toContain("external-path");
  });
});
