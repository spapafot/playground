import { GetTopicAttributesCommand, SetTopicAttributesCommand } from '@aws-sdk/client-sns';
import { grantInvokePermission, lambdaStatementId } from '../../shared/lambda-permission.js';
import {
  addQueuePolicyStatement,
  mergePolicyStatement,
  queueSendStatement,
} from '../../shared/resource-policy.js';
import { toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import type { DestinationType } from './notification-schemas.js';

const S3_SERVICE_PRINCIPAL = 's3.amazonaws.com';
const STATEMENT_ID_PREFIX = 'playground-s3-';

interface Destination {
  destinationType: DestinationType;
  destinationArn: string;
}

async function allowTopicPublish(
  context: S3Context,
  topicArn: string,
  statementId: string,
  bucketArn: string,
): Promise<void> {
  const { Attributes: attributes } = await context
    .sns()
    .send(new GetTopicAttributesCommand({ TopicArn: topicArn }));
  const policy = mergePolicyStatement(attributes?.Policy, {
    Sid: statementId,
    Effect: 'Allow',
    Principal: { Service: S3_SERVICE_PRINCIPAL },
    Action: 'sns:Publish',
    Resource: topicArn,
    Condition: { ArnEquals: { 'aws:SourceArn': bucketArn } },
  });
  if (policy === null) return;
  await context.sns().send(
    new SetTopicAttributesCommand({
      TopicArn: topicArn,
      AttributeName: 'Policy',
      AttributeValue: policy,
    }),
  );
}

/**
 * Lets S3 deliver the bucket's events to a destination. Without it S3 refuses the notification
 * with "Unable to validate the following destination configurations".
 */
export async function allowS3Delivery(
  context: S3Context,
  bucket: string,
  { destinationType, destinationArn }: Destination,
): Promise<void> {
  const bucketArn = toBucketArn(bucket);
  // One statement per bucket and destination, so a second notification changes nothing
  const statementId = lambdaStatementId(`${STATEMENT_ID_PREFIX}${bucket}`);
  switch (destinationType) {
    case 'lambda':
      return grantInvokePermission(context.lambda(), {
        functionArn: destinationArn,
        principal: S3_SERVICE_PRINCIPAL,
        sourceArn: bucketArn,
        statementId,
      });
    case 'sns':
      return allowTopicPublish(context, destinationArn, statementId, bucketArn);
    case 'sqs':
      return addQueuePolicyStatement(
        context.sqs(),
        destinationArn,
        queueSendStatement(statementId, S3_SERVICE_PRINCIPAL, destinationArn, bucketArn),
      );
  }
}
