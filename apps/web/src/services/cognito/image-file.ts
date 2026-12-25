/** The content of a file as base64, as the API takes an image. */
export function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // "data:<type>;base64,<content>"
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error(`The file ${file.name} couldn't be read.`));
    reader.readAsDataURL(file);
  });
}

/** The extension of a file name in lowercase, without the dot; empty without one. */
export function fileExtension(name: string): string {
  return /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
}
