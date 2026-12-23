/** Why a text is not a policy document, or null when it is one. */
export function policyTextError(text: string): string | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? null
      : 'The policy must be a JSON object.';
  } catch {
    return 'The policy is not valid JSON.';
  }
}
