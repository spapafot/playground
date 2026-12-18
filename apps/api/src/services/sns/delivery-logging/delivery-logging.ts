import type { IAMClient } from '@aws-sdk/client-iam';
import { ensureServiceRole } from '../../shared/service-role.js';

/** The attribute prefixes SNS uses, in the order the console lists the protocols. */
export const LOGGING_PROTOCOLS = ['Lambda', 'SQS', 'HTTP', 'Application', 'Firehose'] as const;

export type LoggingProtocol = (typeof LOGGING_PROTOCOLS)[number];

export interface DeliveryLogging {
  protocol: LoggingProtocol;
  successRoleArn: string | null;
  failureRoleArn: string | null;
  /** Percentage of successful deliveries that are logged. */
  successSampleRate: number | null;
}

export interface DeliveryLoggingRoles {
  successRoleArn: string;
  failureRoleArn: string;
}

// The names the console gives the roles it creates
const SUCCESS_ROLE_NAME = 'SNSSuccessFeedback';
const FAILURE_ROLE_NAME = 'SNSFailureFeedback';
const LOG_ACTIONS = [
  'logs:CreateLogGroup',
  'logs:CreateLogStream',
  'logs:PutLogEvents',
  'logs:PutMetricFilter',
  'logs:PutRetentionPolicy',
];

/** The topic attributes that hold the logging settings, such as SQSSuccessFeedbackRoleArn. */
export const DELIVERY_LOGGING_ATTRIBUTES: string[] = LOGGING_PROTOCOLS.flatMap((protocol) => [
  `${protocol}SuccessFeedbackRoleArn`,
  `${protocol}SuccessFeedbackSampleRate`,
  `${protocol}FailureFeedbackRoleArn`,
]);

/** The protocols that log deliveries; one whose roles were cleared keeps only a sample rate. */
export function toDeliveryLogging(attributes: Record<string, string>): DeliveryLogging[] {
  return LOGGING_PROTOCOLS.map((protocol) => {
    const sampleRate = attributes[`${protocol}SuccessFeedbackSampleRate`];
    return {
      protocol,
      successRoleArn: attributes[`${protocol}SuccessFeedbackRoleArn`] || null,
      failureRoleArn: attributes[`${protocol}FailureFeedbackRoleArn`] || null,
      successSampleRate: sampleRate ? Number(sampleRate) : null,
    };
  }).filter(({ successRoleArn, failureRoleArn }) => successRoleArn || failureRoleArn);
}

/** Creates the two roles the console creates, or finds them when they exist already. */
export async function ensureDeliveryLoggingRoles(iam: IAMClient): Promise<DeliveryLoggingRoles> {
  const ensureRole = (roleName: string) =>
    ensureServiceRole(iam, {
      roleName,
      servicePrincipal: 'sns.amazonaws.com',
      description: 'Created by Playground for Amazon SNS delivery status logs',
      policyName: `${roleName}Policy`,
      statements: [{ Effect: 'Allow', Action: LOG_ACTIONS, Resource: '*' }],
    });
  const successRole = await ensureRole(SUCCESS_ROLE_NAME);
  const failureRole = await ensureRole(FAILURE_ROLE_NAME);
  return { successRoleArn: successRole.arn, failureRoleArn: failureRole.arn };
}
