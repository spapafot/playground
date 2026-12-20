/** PutQueryDefinition takes names of up to 255 characters, folders included. */
export const MAX_SAVED_QUERY_NAME_LENGTH = 255;
const FOLDER_SEPARATOR = '/';

/** A saved query's name split at its last "/": the folder path and the query's own name. */
export function splitSavedQueryName(fullName: string): { folder: string; name: string } {
  const index = fullName.lastIndexOf(FOLDER_SEPARATOR);
  return index < 0
    ? { folder: '', name: fullName }
    : { folder: fullName.slice(0, index), name: fullName.slice(index + 1) };
}

/** The folder path with empty parts and spaces around the slashes removed. */
function normalizeFolder(folder: string): string {
  return folder
    .split(FOLDER_SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(FOLDER_SEPARATOR);
}

export function joinSavedQueryName(folder: string, name: string): string {
  const folderPath = normalizeFolder(folder);
  return folderPath ? `${folderPath}${FOLDER_SEPARATOR}${name.trim()}` : name.trim();
}

/** Why the name cannot be saved, or null. */
export function validateSavedQueryName(folder: string, name: string): string | null {
  if (!name.trim()) return 'Enter a query name.';
  if (name.includes(FOLDER_SEPARATOR)) return 'Enter the folder in the Folder field.';
  if (joinSavedQueryName(folder, name).length > MAX_SAVED_QUERY_NAME_LENGTH) {
    return `The folder and name can have up to ${MAX_SAVED_QUERY_NAME_LENGTH} characters.`;
  }
  return null;
}
