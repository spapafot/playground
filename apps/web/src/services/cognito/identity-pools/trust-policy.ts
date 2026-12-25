const TAG_SESSION = 'sts:tagsession';
/** "*" and "sts:*" allow the action too. IAM compares actions without case. */
const TAG_SESSION_PATTERNS: ReadonlySet<string> = new Set(['*', 'sts:*', 'sts:tag*', TAG_SESSION]);

function asList(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function permitsTagSession(statement: unknown): boolean {
  if (typeof statement !== 'object' || statement === null) return false;
  const { Effect: effect, Action: action } = statement as { Effect?: unknown; Action?: unknown };
  return (
    effect === 'Allow' &&
    asList(action).some((name) => TAG_SESSION_PATTERNS.has(String(name).toLowerCase()))
  );
}

/** Whether a role's trust policy lets Cognito tag its sessions, which a claim mapping needs. */
export function allowsTagSession(trustPolicy: string): boolean {
  const { Statement: statements } = JSON.parse(trustPolicy) as { Statement?: unknown };
  return asList(statements).some(permitsTagSession);
}
