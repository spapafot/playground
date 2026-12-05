const PEM_MIME_TYPE = 'application/x-pem-file';

/**
 * Saves a private key as a .pem file through a temporary link; the object URL is released
 * right after the click. The key is never kept in the page state.
 */
export function downloadPrivateKey(fileName: string, privateKey: string): void {
  const url = URL.createObjectURL(new Blob([privateKey], { type: PEM_MIME_TYPE }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** The file name AWS gives the default key: LightsailDefaultKey-us-east-1.pem. */
export function defaultKeyFileName(regionName: string): string {
  return `LightsailDefaultKey-${regionName}.pem`;
}
