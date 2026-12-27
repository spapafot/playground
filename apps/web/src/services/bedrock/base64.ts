const CHUNK_SIZE = 0x8000;

/** Base64 of the bytes, in chunks so a large file does not overflow the call stack. */
export function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK_SIZE));
  }
  return btoa(binary);
}

export function encodeUtf8Base64(text: string): string {
  return encodeBase64(new TextEncoder().encode(text));
}
