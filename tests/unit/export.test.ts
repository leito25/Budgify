// @vitest-environment jsdom
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearExports, printPage, saveCsv } from "../../shared/native/export";

const platform = vi.hoisted(() => ({ android: false, print: vi.fn() }));
vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => platform.android,
}));
vi.mock("@capacitor/core", () => ({
  registerPlugin: () => ({ print: platform.print }),
}));
vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE" },
  Encoding: { UTF8: "utf8" },
  Filesystem: { rmdir: vi.fn(), writeFile: vi.fn() },
}));
vi.mock("@capacitor/share", () => ({ Share: { share: vi.fn() } }));

const CSV = "name,amount\nLaptop,10";
const FILE = "budgify-personal-amortization.csv";
let downloads: { name: string; blob: Blob }[] = [];

beforeEach(() => {
  platform.android = false;
  downloads = [];
  let blob: Blob;
  URL.createObjectURL = vi.fn((made) => ((blob = made as Blob), "blob:csv"));
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ name: this.download, blob });
  });
  vi.stubGlobal("print", vi.fn());
  vi.mocked(Filesystem.rmdir).mockResolvedValue();
  vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: "file:///c/f.csv" });
  vi.mocked(Share.share).mockResolvedValue({});
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** jsdom's Blob has no arrayBuffer(). */
const bytes = (blob: Blob) =>
  new Promise<number[]>((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve([...new Uint8Array(reader.result as ArrayBuffer)]);
    reader.readAsArrayBuffer(blob);
  });

describe("on the web", () => {
  it("downloads the CSV and prints with the browser", async () => {
    await saveCsv(CSV, FILE);
    await printPage();
    await clearExports();

    expect(downloads.map((file) => file.name)).toEqual([FILE]);
    expect(window.print).toHaveBeenCalledOnce();
    expect(platform.print).not.toHaveBeenCalled();
    expect(Share.share).not.toHaveBeenCalled();
    expect(Filesystem.rmdir).not.toHaveBeenCalled();
  });
});

describe("in the app", () => {
  it("shares the same text and file name as the web download", async () => {
    await saveCsv(CSV, FILE);
    platform.android = true;
    await saveCsv(CSV, FILE);

    const [written] = vi.mocked(Filesystem.writeFile).mock.calls[0];
    expect(written.path).toBe(`exports/${FILE}`);
    expect(written.directory).toBe(Directory.Cache);
    expect([...new TextEncoder().encode(written.data as string)]).toEqual(
      await bytes(downloads[0].blob),
    );
    expect(Share.share).toHaveBeenCalledWith({
      files: ["file:///c/f.csv"],
      dialogTitle: FILE,
    });
    expect(downloads).toHaveLength(1);
  });

  it("clears earlier exports before writing the next", async () => {
    platform.android = true;

    await saveCsv(CSV, FILE);

    const cleared = vi.mocked(Filesystem.rmdir).mock.invocationCallOrder[0];
    const written = vi.mocked(Filesystem.writeFile).mock.invocationCallOrder[0];
    expect(cleared).toBeLessThan(written);
  });

  it("is quiet when the share sheet is closed", async () => {
    platform.android = true;
    vi.mocked(Share.share).mockRejectedValue(new Error("Share canceled"));

    await expect(saveCsv(CSV, FILE)).resolves.toBeUndefined();
  });

  it("reports a failed write or share", async () => {
    platform.android = true;
    vi.mocked(Share.share).mockRejectedValueOnce(new Error("No activity"));
    await expect(saveCsv(CSV, FILE)).rejects.toThrow("No activity");

    vi.mocked(Filesystem.writeFile).mockRejectedValue(new Error("Disk full"));
    await expect(saveCsv(CSV, FILE)).rejects.toThrow("Disk full");
  });

  it("carries on when there is no folder to clear", async () => {
    platform.android = true;
    vi.mocked(Filesystem.rmdir).mockRejectedValue(new Error("Not found"));

    await expect(clearExports()).resolves.toBeUndefined();
  });

  it("prints through Android", async () => {
    platform.android = true;

    await printPage();

    expect(platform.print).toHaveBeenCalledOnce();
    expect(window.print).not.toHaveBeenCalled();
  });
});
