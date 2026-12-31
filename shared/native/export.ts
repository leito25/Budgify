/** Saving and printing: the browser's way on the web, Android's way in the app. */
import { registerPlugin } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { csvFileText, downloadCsvFile } from "../ui/download-csv";
import { isAndroidApp } from "./platform";

/** In the app's cache, the only place shared files are written. */
const FOLDER = "exports";

/** Our own plugin: android/app/src/main/java/com/budgify/app/PrintPlugin.java */
const printer = registerPlugin<{ print(): Promise<void> }>("BudgifyPrint");

/**
 * Deletes earlier shared files. Not done as the share sheet closes, because the
 * receiving app may still be reading.
 */
export async function clearExports(): Promise<void> {
  if (!isAndroidApp()) return;
  await Filesystem.rmdir({
    path: FOLDER,
    directory: Directory.Cache,
    recursive: true,
  }).catch(() => undefined); // there was nothing to delete
}

export async function saveCsv(csv: string, fileName: string): Promise<void> {
  if (!isAndroidApp()) return downloadCsvFile(csv, fileName);
  await clearExports();
  const { uri } = await Filesystem.writeFile({
    path: `${FOLDER}/${fileName}`,
    directory: Directory.Cache,
    data: csvFileText(csv),
    encoding: Encoding.UTF8,
    recursive: true,
  });
  try {
    await Share.share({ files: [uri], dialogTitle: fileName });
  } catch (error) {
    // Closing the sheet is not a failure.
    if (!(error instanceof Error && /cancel/i.test(error.message))) throw error;
  }
}

export async function printPage(): Promise<void> {
  if (!isAndroidApp()) return window.print();
  await printer.print();
}
