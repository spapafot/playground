import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  type SQSClient,
} from '@aws-sdk/client-sqs';

const POLICY_VERSION = '2012-10-17';
const ARN_SEPARATOR = ':';
/** arn:aws:sqs:<region>:<account>:<queue name> */
const QUEUE_ACCOUNT_ARN_INDEX = 4;
const QUEUE_NAME_ARN_INDEX = 5;

export interface PolicyStatement {
  Sid?: string;
  [field: string]: unknown;
}

interface PolicyDocument {
  Version?: string;
  Statement?: PolicyStatement[] | PolicyStatement;
  [field: string]: unknown;
}

function parsePolicy(policyText: string | undefined): PolicyDocument {
  if (!policyText) return { Version: POLICY_VERSION, Statement: [] };
  return JSON.parse(policyText) as PolicyDocument;
}

function statementsOf(policy: PolicyDocument): PolicyStatement[] {
  if (!policy.Statement) return [];
  return Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
}

/** Adds the statement, replacing an earlier one with the same Sid. Returns null if unchanged. */
export function mergePolicyStatement(
  policyText: string | undefined,
  statement: PolicyStatement,
): string | null {
  const policy = parsePolicy(policyText);
  const statements = statementsOf(policy);
  const existing = statements.find((candidate) => candidate.Sid === statement.Sid);
  if (existing && JSON.stringify(existing) === JSON.stringify(statement)) return null;

  const otherStatements = statements.filter((candidate) => candidate.Sid !== statement.Sid);
  return JSON.stringify({
    ...policy,
    Version: policy.Version ?? POLICY_VERSION,
    Statement: [...otherStatements, statement],
  });
}

/**
 * A statement that lets a service send messages to a queue for one source, as the console adds
 * when it connects a rule or a topic to a queue.
 */
export function queueSendStatement(
  sid: string,
  servicePrincipal: string,
  queueArn: string,
  sourceArn: string,
): PolicyStatement {
  return {
    Sid: sid,
    Effect: 'Allow',
    Principal: { Service: servicePrincipal },
    Action: 'sqs:SendMessage',
    Resource: queueArn,
    Condition: { ArnEquals: { 'aws:SourceArn': sourceArn } },
  };
}

/** Merges the statement into the queue's access policy, leaving its other statements alone. */
export async function addQueuePolicyStatement(
  client: SQSClient,
  queueArn: string,
  statement: PolicyStatement,
): Promise<void> {
  const parts = queueArn.split(ARN_SEPARATOR);
  const { QueueUrl: queueUrl } = await client.send(
    new GetQueueUrlCommand({
      QueueName: parts[QUEUE_NAME_ARN_INDEX],
      QueueOwnerAWSAccountId: parts[QUEUE_ACCOUNT_ARN_INDEX],
    }),
  );
  const attributes = await client.send(
    new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['Policy'] }),
  );
  const policy = mergePolicyStatement(attributes.Attributes?.Policy, statement);
  if (policy === null) return;
  await client.send(
    new SetQueueAttributesCommand({ QueueUrl: queueUrl, Attributes: { Policy: policy } }),
  );
}
