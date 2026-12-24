/** The user data of a launch, as typed. */
export interface UserDataDraft {
  userData: string;
  /** "User data has already been base64 encoded". */
  userDataEncoded: boolean;
}

const MAX_USER_DATA_BYTES = 16 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/\s]*={0,2}\s*$/;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The text of the bytes, or null when they are not UTF-8. */
function textOf(bytes: Uint8Array): string | null {
  try {
    // A byte order mark stays in the text, so that the same bytes are sent again
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Base64 of the UTF-8 text, as EC2 stores user data. */
export function encodeBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

/** The text of base64 user data, or null when it is not UTF-8 text. */
export function decodeBase64(base64: string): string | null {
  try {
    return textOf(Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** The content of a file: its text, or its bytes in base64 when it is not text. */
export async function readUserDataFile(file: File): Promise<UserDataDraft> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = textOf(bytes);
  return text === null
    ? { userData: bytesToBase64(bytes), userDataEncoded: true }
    : { userData: text, userDataEncoded: false };
}

/** What to send, or undefined without user data. */
export function toUserData({ userData, userDataEncoded }: UserDataDraft): string | undefined {
  if (!userData) return undefined;
  return userDataEncoded ? userData.replace(/\s/g, '') : encodeBase64(userData);
}

/** The decoded size, or null when "already base64 encoded" text is not base64. */
function userDataBytes({ userData, userDataEncoded }: UserDataDraft): number | null {
  if (!userDataEncoded) return new TextEncoder().encode(userData).length;
  if (!BASE64_PATTERN.test(userData)) return null;
  try {
    return atob(userData.replace(/\s/g, '')).length;
  } catch {
    return null;
  }
}

/** EC2 counts the bytes of the UTF-8 text, not its characters. */
export function userDataError(draft: UserDataDraft): string | undefined {
  if (!draft.userData) return undefined;
  const bytes = userDataBytes(draft);
  if (bytes === null) return 'The user data is not valid base64.';
  return bytes > MAX_USER_DATA_BYTES ? 'User data is limited to 16 KB.' : undefined;
}
