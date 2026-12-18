import {
  AddPermissionCommand,
  GetPolicyCommand,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import { GetTopicAttributesCommand, SetTopicAttributesCommand } from '@aws-sdk/client-sns';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
} from '@aws-sdk/client-sqs';
import { lambdaStatementId } from '../../shared/lambda-permission.js';
import { mergePolicyStatement, queueSendStatement } from '../../shared/resource-policy.js';
import { isAwsError, toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import type { DestinationType } from './notification-schemas.js';

const S3_SERVICE_PRINCIPAL = 's3.amazonaws.com';
const STATEMENT_ID_PREFIX = 'playground-s3-';
const INVOKE_ACTION = 'lambda:InvokeFunction';
const NO_POLICY_ERROR = 'ResourceNotFoundException';
const STATEMENT_EXISTS_ERROR = 'ResourceConflictException';
const ARN_SEPARATOR = ':';
/** arn:aws:sqs:<region>:<account>:<queue name> */
const QUEUE_ACCOUNT_ARN_INDEX = 4;
const QUEUE_NAME_ARN_INDEX = 5;

interface Destination {
  destinationType: DestinationType;
  destinationArn: string;
}

/** Takes back what allowS3Delivery changed; it does nothing when the access was already there. */
export type UndoDelivery = () => Promise<void>;

const NOTHING_TO_UNDO: UndoDelivery = async () => {};

async function allowTopicPublish(
  context: S3Context,
  topicArn: string,
  statementId: string,
  bucketArn: string,
): Promise<UndoDelivery> {
  const sns = context.sns();
  const { Attributes: attributes } = await sns.send(
    new GetTopicAttributesCommand({ TopicArn: topicArn }),
  );
  const previousPolicy = attributes?.Policy;
  const policy = mergePolicyStatement(previousPolicy, {
    Sid: statementId,
    Effect: 'Allow',
    Principal: { Service: S3_SERVICE_PRINCIPAL },
    Action: 'sns:Publish',
    Resource: topicArn,
    Condition: { ArnEquals: { 'aws:SourceArn': bucketArn } },
  });
  if (policy === null) return NOTHING_TO_UNDO;
  const setPolicy = (value: string) =>
    sns.send(
      new SetTopicAttributesCommand({
        TopicArn: topicArn,
        AttributeName: 'Policy',
        AttributeValue: value,
      }),
    );
  await setPolicy(policy);
  return async () => {
    await setPolicy(previousPolicy ?? '');
  };
}

async function allowQueueSend(
  context: S3Context,
  queueArn: string,
  statementId: string,
  bucketArn: string,
): Promise<UndoDelivery> {
  const sqs = context.sqs();
  const parts = queueArn.split(ARN_SEPARATOR);
  const { QueueUrl: queueUrl } = await sqs.send(
    new GetQueueUrlCommand({
      QueueName: parts[QUEUE_NAME_ARN_INDEX],
      QueueOwnerAWSAccountId: parts[QUEUE_ACCOUNT_ARN_INDEX],
    }),
  );
  const attributes = await sqs.send(
    new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['Policy'] }),
  );
  const previousPolicy = attributes.Attributes?.Policy;
  const policy = mergePolicyStatement(
    previousPolicy,
    queueSendStatement(statementId, S3_SERVICE_PRINCIPAL, queueArn, bucketArn),
  );
  if (policy === null) return NOTHING_TO_UNDO;
  const setPolicy = (value: string) =>
    sqs.send(new SetQueueAttributesCommand({ QueueUrl: queueUrl, Attributes: { Policy: value } }));
  await setPolicy(policy);
  return async () => {
    await setPolicy(previousPolicy ?? '');
  };
}

async function hasFunctionStatement(
  context: S3Context,
  functionArn: string,
  statementId: string,
): Promise<boolean> {
  try {
    const response = await context
      .lambda()
      .send(new GetPolicyCommand({ FunctionName: functionArn }));
    const policy = JSON.parse(response?.Policy ?? '{}') as { Statement?: Array<{ Sid?: string }> };
    return (policy.Statement ?? []).some((statement) => statement.Sid === statementId);
  } catch (error) {
    if (isAwsError(error, NO_POLICY_ERROR)) return false;
    throw error;
  }
}

async function allowFunctionInvoke(
  context: S3Context,
  functionArn: string,
  statementId: string,
  bucketArn: string,
): Promise<UndoDelivery> {
  if (await hasFunctionStatement(context, functionArn, statementId)) return NOTHING_TO_UNDO;
  const lambda = context.lambda();
  try {
    await lambda.send(
      new AddPermissionCommand({
        FunctionName: functionArn,
        StatementId: statementId,
        Action: INVOKE_ACTION,
        Principal: S3_SERVICE_PRINCIPAL,
        SourceArn: bucketArn,
      }),
    );
  } catch (error) {
    // Another save added the same statement in the meantime, and it may still need it
    if (isAwsError(error, STATEMENT_EXISTS_ERROR)) return NOTHING_TO_UNDO;
    throw error;
  }
  return async () => {
    await lambda.send(
      new RemovePermissionCommand({ FunctionName: functionArn, StatementId: statementId }),
    );
  };
}

/**
 * Lets S3 deliver the bucket's events to a destination. Without it S3 refuses the notification
 * with "Unable to validate the following destination configurations". Returns how to take the
 * change back when S3 refuses the notification for another reason.
 */
export async function allowS3Delivery(
  context: S3Context,
  bucket: string,
  { destinationType, destinationArn }: Destination,
): Promise<UndoDelivery> {
  const bucketArn = toBucketArn(bucket);
  // One statement per bucket and destination, so a second notification changes nothing
  const statementId = lambdaStatementId(`${STATEMENT_ID_PREFIX}${bucket}`);
  switch (destinationType) {
    case 'lambda':
      return allowFunctionInvoke(context, destinationArn, statementId, bucketArn);
    case 'sns':
      return allowTopicPublish(context, destinationArn, statementId, bucketArn);
    case 'sqs':
      return allowQueueSend(context, destinationArn, statementId, bucketArn);
  }
}
