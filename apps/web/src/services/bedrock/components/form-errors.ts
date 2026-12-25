/** Whether any message is set in the errors of a form, also inside its lists. */
export function hasErrors(errors: unknown): boolean {
  if (typeof errors === 'string') return true;
  if (typeof errors !== 'object' || errors === null) return false;
  return Object.values(errors).some(hasErrors);
}
