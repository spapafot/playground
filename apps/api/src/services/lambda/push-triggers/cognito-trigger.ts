import { DescribeUserPoolCommand } from '@aws-sdk/client-cognito-identity-provider';
import type { LambdaContext } from '../lambda-context.js';
import {
  emptyWhenMissing,
  permittedSources,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'cognito-idp.amazonaws.com';

/** Read only: a user pool's Lambda triggers are set on the user pool's own page. */
export interface CognitoTrigger extends TriggerFields<'cognito'> {
  userPoolId: string;
  userPoolName: string;
  /** The steps that invoke the function, for example "PreSignUp". */
  triggerTypes: string[];
}

/** Most entries of LambdaConfig are an ARN; the versioned ones hold it as LambdaArn. */
function invokes(entry: unknown, functionArn: string): boolean {
  if (typeof entry === 'string') return entry === functionArn;
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'LambdaArn' in entry &&
    entry.LambdaArn === functionArn
  );
}

async function listUserPoolTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  sourceArn: string,
): Promise<CognitoTrigger[]> {
  const userPoolId = sourceArn.slice(sourceArn.lastIndexOf('/') + 1);
  const { UserPool: pool } = await context
    .cognito()
    .send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  const triggerTypes = Object.entries(pool?.LambdaConfig ?? {})
    .filter(([, entry]) => invokes(entry, target.functionArn))
    .map(([triggerType]) => triggerType);
  if (triggerTypes.length === 0) return [];
  return [
    {
      id: `cognito:${userPoolId}`,
      source: 'cognito',
      sourceArn,
      userPoolId,
      userPoolName: pool?.Name ?? userPoolId,
      triggerTypes,
    },
  ];
}

export async function listCognitoTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<CognitoTrigger[]> {
  const triggers = await Promise.all(
    permittedSources(target, PRINCIPAL).map((sourceArn) =>
      emptyWhenMissing(listUserPoolTriggers(context, target, sourceArn)),
    ),
  );
  return triggers.flat();
}
