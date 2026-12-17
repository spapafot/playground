import { formatJsonDocument } from '../json-document';

const POLICY_VERSION = '2012-10-17';

interface PolicyDocument {
  Version?: string;
  Statement?: unknown;
}

/**
 * Adds the console's empty statement to a policy text, starting a policy when there is none.
 * Returns null when the text is not a JSON object, so nothing the user typed gets lost.
 */
export function addNewStatement(policyText: string): string | null {
  let policy: PolicyDocument;
  try {
    policy = policyText.trim() ? (JSON.parse(policyText) as PolicyDocument) : {};
  } catch {
    return null;
  }
  if (typeof policy !== 'object' || policy === null || Array.isArray(policy)) return null;

  const { Statement: current = [] } = policy;
  const statements: unknown[] = Array.isArray(current) ? current : [current];
  const statement = {
    Sid: `Statement${statements.length + 1}`,
    Principal: {},
    Effect: 'Allow',
    Action: [],
    Resource: [],
  };
  return formatJsonDocument(
    JSON.stringify({ Version: POLICY_VERSION, ...policy, Statement: [...statements, statement] }),
  );
}
