import { EMPTY_VALUE } from '../../config';

/** "Fri, 02 Jan 2026 10:00:00 GMT", as every date of the console's Parameter Store. */
export function formatGmt(isoDate: string | null): string {
  return isoDate ? new Date(isoDate).toUTCString() : EMPTY_VALUE;
}

/** AWS counts the characters of a value, so an emoji counts once. */
export function countCharacters(text: string): number {
  return [...text].length;
}
