const PRIORITY_PATTERN = /^\d{1,10}$/;
const MAX_PRIORITY = 2_147_483_647;

export function priorityError(text: string): string | undefined {
  return PRIORITY_PATTERN.test(text) && Number(text) <= MAX_PRIORITY
    ? undefined
    : `Enter a whole number from 0 to ${MAX_PRIORITY}.`;
}
