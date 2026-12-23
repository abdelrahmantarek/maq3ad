/** Hands a file made in the browser to the visitor as a download. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari still reads the address after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
