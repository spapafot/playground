import {
  DeleteResourcePolicyCommand,
  GetResourcePolicyCommand,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-dynamodb';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { describeTable, isErrorNamed, waitUntil } from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';

// The emulator, like AWS, shows a policy change to reads after about 2 seconds
const POLICY_VISIBILITY_TIMEOUT_MS = 10_000;
const POLICY_VISIBILITY_POLL_MS = 500;

export interface ResourcePolicy {
  /** The policy document as DynamoDB stores it, or null when the table has none. */
  policy: string | null;
  revisionId: string | null;
}

const NO_POLICY: ResourcePolicy = { policy: null, revisionId: null };
/** The ExpectedRevisionId of a policy that may only be saved when the table has none. */
const NO_POLICY_REVISION = 'NO_POLICY';

/** The policy of a table or stream ARN; a missing policy is an empty result, not an error. */
export async function readResourcePolicy(
  context: DynamodbContext,
  resourceArn: string,
): Promise<ResourcePolicy> {
  try {
    const response = await context
      .dynamodb()
      .send(new GetResourcePolicyCommand({ ResourceArn: resourceArn }));
    return { policy: response.Policy ?? null, revisionId: response.RevisionId ?? null };
  } catch (error) {
    if (isErrorNamed(error, 'PolicyNotFoundException')) return NO_POLICY;
    throw error;
  }
}

async function tableArnOf(context: DynamodbContext, tableName: string): Promise<string> {
  const { TableArn: tableArn } = await describeTable(context, tableName);
  if (!tableArn) throw new Error(`Table ${tableName} has no ARN.`);
  return tableArn;
}

export function createPoliciesService(context: DynamodbContext) {
  async function getPolicy(tableName: string): Promise<ResourcePolicy> {
    return readResourcePolicy(context, await tableArnOf(context, tableName));
  }

  /** Saves the policy, unless `loaded`, the revision that the page showed, is an old one. */
  async function savePolicy(
    tableName: string,
    resourceArn: string,
    policy: string,
    loaded: ResourcePolicy | undefined,
  ): Promise<string | undefined> {
    try {
      const { RevisionId: revisionId } = await context.dynamodb().send(
        new PutResourcePolicyCommand({
          ResourceArn: resourceArn,
          Policy: policy,
          ExpectedRevisionId: loaded && (loaded.revisionId ?? NO_POLICY_REVISION),
        }),
      );
      return revisionId;
    } catch (error) {
      // The name that DynamoDB gives to a policy with another revision, not only to a missing one
      if (!loaded || !isErrorNamed(error, 'PolicyNotFoundException')) throw error;
      // The page reads the policy again after this answer, and must not get the old one
      await waitUntil(
        async () =>
          (await readResourcePolicy(context, resourceArn)).revisionId !== loaded.revisionId,
        POLICY_VISIBILITY_TIMEOUT_MS,
        POLICY_VISIBILITY_POLL_MS,
      );
      throw changedSinceOpenedError(`The resource-based policy of ${tableName}`);
    }
  }

  /** Saves the policy, then waits until later reads return it. */
  async function putPolicy(
    tableName: string,
    policy: string,
    loaded?: ResourcePolicy,
  ): Promise<void> {
    const resourceArn = await tableArnOf(context, tableName);
    const revisionId = await savePolicy(tableName, resourceArn, policy, loaded);
    await waitUntil(
      async () => (await readResourcePolicy(context, resourceArn)).revisionId === revisionId,
      POLICY_VISIBILITY_TIMEOUT_MS,
      POLICY_VISIBILITY_POLL_MS,
    );
  }

  async function deletePolicy(tableName: string): Promise<void> {
    const resourceArn = await tableArnOf(context, tableName);
    await context.dynamodb().send(new DeleteResourcePolicyCommand({ ResourceArn: resourceArn }));
    await waitUntil(
      async () => (await readResourcePolicy(context, resourceArn)).policy === null,
      POLICY_VISIBILITY_TIMEOUT_MS,
      POLICY_VISIBILITY_POLL_MS,
    );
  }

  return { getPolicy, putPolicy, deletePolicy };
}

export type PoliciesService = ReturnType<typeof createPoliciesService>;
