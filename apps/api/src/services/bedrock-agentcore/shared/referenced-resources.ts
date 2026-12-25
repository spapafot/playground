import {
  GetCapacityProviderCommand,
  GetPolicyEngineCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import type { AgentCoreContext } from '../agentcore-context.js';

const HTTP_BAD_REQUEST = 400;
const NOT_FOUND_ERROR = 'ResourceNotFoundException';

function idOf(arn: string): string {
  return arn.split('/').at(-1) ?? '';
}

/**
 * The service takes the ARN of a resource that is gone. The answer is a 400, because a 404 would
 * say that the resource which is saved does not exist.
 */
async function assertExists(
  resource: string,
  read: () => Promise<{ status?: string }>,
): Promise<void> {
  try {
    if ((await read()).status !== 'DELETING') return;
  } catch (error) {
    if (!(error instanceof Error) || error.name !== NOT_FOUND_ERROR) throw error;
  }
  throw Object.assign(new Error(`${resource} does not exist any more. Nothing was saved.`), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/** For a policy engine that a save newly names. A stored one that is gone blocks no other change. */
export function assertPolicyEngineExists(context: AgentCoreContext, arn: string): Promise<void> {
  const policyEngineId = idOf(arn);
  return assertExists(`Policy engine ${policyEngineId}`, () =>
    context.control().send(new GetPolicyEngineCommand({ policyEngineId })),
  );
}

/** The same for the capacity provider of an agent. */
export function assertCapacityProviderExists(
  context: AgentCoreContext,
  arn: string,
): Promise<void> {
  const capacityProviderId = idOf(arn);
  return assertExists(`Capacity provider ${capacityProviderId}`, () =>
    context.control().send(new GetCapacityProviderCommand({ capacityProviderId })),
  );
}
