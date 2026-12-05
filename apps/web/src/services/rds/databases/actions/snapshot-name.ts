const MAX_SNAPSHOT_ID_LENGTH = 255;
// RDS identifiers: a letter first, then letters, digits and hyphens, no "--", no trailing "-"
const SNAPSHOT_ID_PATTERN = /^[A-Za-z](?!.*--)[A-Za-z0-9-]*(?<!-)$/;

/** Worded like the console's identifier constraints on the create form. */
export const SNAPSHOT_NAME_CONSTRAINT =
  "The snapshot identifier is case-insensitive, but is stored as all lowercase. Constraints: 1 to 255 alphanumeric characters or hyphens. First character must be a letter. Can't contain two consecutive hyphens. Can't end with a hyphen.";

/** The error under a snapshot name field, or null when RDS accepts the name. */
export function validateSnapshotName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a snapshot name.';
  if (trimmed.length > MAX_SNAPSHOT_ID_LENGTH || !SNAPSHOT_ID_PATTERN.test(trimmed)) {
    return 'The snapshot name does not meet the constraints.';
  }
  return null;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** "<id>-snapshot-20261121-1015": a name no earlier stop of the same database used. */
export function defaultStopSnapshotName(databaseId: string, now: Date): string {
  const date = `${now.getFullYear()}${padTwoDigits(now.getMonth() + 1)}${padTwoDigits(now.getDate())}`;
  const time = `${padTwoDigits(now.getHours())}${padTwoDigits(now.getMinutes())}`;
  return `${databaseId}-snapshot-${date}-${time}`;
}

export function defaultFinalSnapshotName(databaseId: string): string {
  return `${databaseId}-final-snapshot`;
}
