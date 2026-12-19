const MAX_INLINE_POLICY_NAME_LENGTH = 128;
const POLICY_NAME_PATTERN = /^[\w+=,.@-]+$/;

/** Name errors; PutRolePolicy would silently replace a policy with a taken name. */
export function validateInlinePolicyName(
  policyName: string,
  takenNames: readonly string[],
  principalName: string,
): string | undefined {
  const name = policyName.trim();
  if (!name) return 'Enter a policy name.';
  if (name.length > MAX_INLINE_POLICY_NAME_LENGTH) {
    return `The policy name can have up to ${MAX_INLINE_POLICY_NAME_LENGTH} characters.`;
  }
  if (!POLICY_NAME_PATTERN.test(name)) return "Use alphanumeric and '+=,.@-_' characters.";
  if (takenNames.includes(name)) {
    return `${principalName} already has an inline policy named ${name}.`;
  }
  return undefined;
}
