export interface PolicyStatement {
  sid: string | null;
  effect: string;
  principals: string[];
  actions: string[];
  resources: string[];
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A policy element that holds one text or a list of them. */
function toTexts(value: unknown): string[] {
  const values: unknown[] = Array.isArray(value) ? value : [value];
  return values.filter((entry): entry is string => typeof entry === 'string');
}

/** "*", or one entry per principal such as "AWS: arn:aws:iam::111122223333:root". */
function toPrincipals(value: unknown): string[] {
  if (!isObject(value)) return toTexts(value);
  return Object.entries(value).flatMap(([type, ids]) => toTexts(ids).map((id) => `${type}: ${id}`));
}

/** The statements of a policy document; none when the text is no policy. */
export function policyStatementsOf(policyText: string): PolicyStatement[] {
  let policy: unknown;
  try {
    policy = JSON.parse(policyText);
  } catch {
    return [];
  }
  if (!isObject(policy)) return [];
  const statements: unknown[] = Array.isArray(policy.Statement)
    ? policy.Statement
    : [policy.Statement];
  return statements.filter(isObject).map((statement) => ({
    sid: typeof statement.Sid === 'string' ? statement.Sid : null,
    effect: typeof statement.Effect === 'string' ? statement.Effect : '',
    principals: toPrincipals(statement.Principal),
    actions: toTexts(statement.Action),
    resources: toTexts(statement.Resource),
  }));
}
