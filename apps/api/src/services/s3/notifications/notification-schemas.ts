import { z } from 'zod';
import { isLambdaFunctionArn } from '../../shared/lambda-permission.js';

const QUEUE_ARN_PATTERN = /^arn:aws[a-z-]*:sqs:[a-z0-9-]+:\d{12}:[A-Za-z0-9_-]+(\.fifo)?$/;
const TOPIC_ARN_PATTERN = /^arn:aws[a-z-]*:sns:[a-z0-9-]+:\d{12}:[A-Za-z0-9_-]+(\.fifo)?$/;
const MAX_NAME_LENGTH = 255;

export type DestinationType = 'lambda' | 'sns' | 'sqs';

/** Only for ARNs the schema below let through, so anything else is a queue. */
export function destinationTypeFromArn(arn: string): DestinationType {
  if (isLambdaFunctionArn(arn)) return 'lambda';
  return TOPIC_ARN_PATTERN.test(arn) ? 'sns' : 'sqs';
}

export const eventNotificationSchema = z.object({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  // S3 names an unknown event itself
  events: z.array(z.string().min(1)).min(1, 'Choose at least one event type'),
  prefix: z.string().default(''),
  suffix: z.string().default(''),
  destinationArn: z
    .string()
    .trim()
    .refine(
      (arn) =>
        isLambdaFunctionArn(arn) || TOPIC_ARN_PATTERN.test(arn) || QUEUE_ARN_PATTERN.test(arn),
      'Expected the ARN of a Lambda function, an SNS topic or an SQS queue',
    ),
});

export type EventNotificationInput = z.infer<typeof eventNotificationSchema>;

export const deleteNotificationsSchema = z.object({ names: z.array(z.string().min(1)).min(1) });
