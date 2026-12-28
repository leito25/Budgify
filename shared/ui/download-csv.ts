/** The byte order mark lets spreadsheets read UTF-8. */
export function csvFileText(csv: string): string {
  return `\uFEFF${csv}`;
}

/** Saves text as a CSV file through the browser. */
export function downloadCsvFile(csv: string, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([csvFileText(csv)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
