import type { BedrockContext } from '../bedrock-context.js';
import { settledExceptNotFound } from '../build-assess/build-assess-format.js';
import {
  getGuardrail,
  type GuardrailDto,
  listGuardrails,
  listGuardrailVersions,
} from './guardrails-service.js';

const HTTP_CONFLICT = 409;
const DRAFT_VERSION = 'DRAFT';

/** The working draft and the versions of a guardrail that use the policy or one of its versions. */
async function revisionsUsing(
  context: BedrockContext,
  policyArn: string,
  guardrailId: string,
): Promise<GuardrailDto[]> {
  const versions = await listGuardrailVersions(context, guardrailId);
  const revisions = await settledExceptNotFound([
    getGuardrail(context, guardrailId),
    ...versions.map(({ version }) => getGuardrail(context, guardrailId, version)),
  ]);
  return revisions.filter(({ automatedReasoning }) =>
    automatedReasoning?.policyArns.some(
      (arn) => arn === policyArn || arn.startsWith(`${policyArn}:`),
    ),
  );
}

function describeRevisions(revisions: readonly GuardrailDto[]): string {
  const [first] = revisions;
  const names = revisions.map(({ version }) =>
    version === DRAFT_VERSION ? 'working draft' : `version ${version}`,
  );
  return `${first?.name} (${names.join(', ')})`;
}

/**
 * Bedrock deletes a policy with force also while a guardrail uses it. The guardrail would keep the
 * ARN of a policy that is gone, so this names the guardrails and refuses.
 */
export async function assertNoGuardrailUses(
  context: BedrockContext,
  policyArn: string,
): Promise<void> {
  const guardrails = await listGuardrails(context);
  const usages = await settledExceptNotFound(
    guardrails.map(({ id }) => revisionsUsing(context, policyArn, id)),
  );
  const users = usages.filter((revisions) => revisions.length > 0).map(describeRevisions);
  if (users.length === 0) return;
  throw Object.assign(
    new Error(
      `Nothing was deleted, because guardrails use the policy: ${users.join('; ')}. Take the policy out of each working draft, and delete each version that uses it.`,
    ),
    { name: 'PolicyInUse', $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}
