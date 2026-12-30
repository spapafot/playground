import {
  DeleteResourcePolicyCommand,
  GetResourcePolicyCommand,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-kinesis';
import { assertLoadedPolicy } from '../shared/loaded-state.js';
import type { KinesisContext } from './kinesis-common.js';

const NO_POLICY = '{}';

/** The policy of a stream or a consumer, null without one. Kinesis answers "{}" then. */
export async function readPolicyText(context: KinesisContext, arn: string): Promise<string | null> {
  const { Policy: policy } = await context
    .kinesis()
    .send(new GetResourcePolicyCommand({ ResourceARN: arn }));
  return !policy || policy === NO_POLICY ? null : policy;
}

export interface PolicyChange {
  policy: string;
  /** The policy that the form was opened with, null for none. */
  loaded?: string | null;
}

export async function saveSharingPolicy(
  context: KinesisContext,
  arn: string,
  { policy, loaded }: PolicyChange,
): Promise<void> {
  assertLoadedPolicy('The sharing policy', loaded, await readPolicyText(context, arn));
  await context.kinesis().send(new PutResourcePolicyCommand({ ResourceARN: arn, Policy: policy }));
}

export async function deleteSharingPolicy(context: KinesisContext, arn: string): Promise<void> {
  await context.kinesis().send(new DeleteResourcePolicyCommand({ ResourceARN: arn }));
}
