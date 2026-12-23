/** The user data of a launch, as typed. */
export interface UserDataDraft {
  userData: string;
  /** "User data has already been base64 encoded". */
  userDataEncoded: boolean;
}

const MAX_USER_DATA_BYTES = 16 * 1024;
const BASE64_PATTERN = /^[A-Za-z0-9+/\s]*={0,2}\s*$/;

/** Base64 of the UTF-8 text, as EC2 stores user data. */
export function encodeBase64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The text of base64 user data, or null when it is not UTF-8 text. */
export function decodeBase64(base64: string): string | null {
  try {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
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

export function userDataError(draft: UserDataDraft): string | undefined {
  if (!draft.userData) return undefined;
  const bytes = userDataBytes(draft);
  if (bytes === null) return 'The user data is not valid base64.';
  return bytes > MAX_USER_DATA_BYTES ? 'User data is limited to 16 KB.' : undefined;
}
