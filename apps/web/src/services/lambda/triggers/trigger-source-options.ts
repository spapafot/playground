import type { SelectProps } from '@cloudscape-design/components/select';

import {
  SERVICE_ICONS,
  serviceIconUrl,
  type ServiceIconRef,
} from '../../../components/service-icons';
import type { PollerSource } from './poller-form';
import type { CreatePushTriggerInput } from './trigger-types';

export type TriggerSource = PollerSource | CreatePushTriggerInput['source'];

function option(
  value: TriggerSource,
  label: string,
  tags: string,
  icon?: ServiceIconRef,
): SelectProps.Option {
  return {
    value,
    label,
    tags: tags.split(' '),
    ...(icon ? { iconUrl: serviceIconUrl(icon), iconAlt: '' } : { iconName: 'multiscreen' }),
  };
}

/** The console's groups and tag words, with the sources that invoke a function in the emulator. */
export const TRIGGER_SOURCE_GROUPS: SelectProps.OptionGroup[] = [
  {
    label: 'APIs/interactive/web',
    options: [
      option(
        'apigateway',
        'API Gateway',
        'aws api application-services backend HTTP REST serverless',
        SERVICE_ICONS.apigateway,
      ),
      option(
        'elasticloadbalancing',
        'Application Load Balancer',
        'aws HTTP load-balancing server web',
        SERVICE_ICONS.ec2,
      ),
    ],
  },
  {
    label: 'Batch/bulk data processing',
    options: [
      option('iot', 'AWS IoT', 'aws asynchronous devices iot'),
      option(
        'logs',
        'CloudWatch Logs',
        'aws asynchronous cw logging management-tools',
        SERVICE_ICONS.cloudwatch,
      ),
      option(
        'eventbridge',
        'EventBridge',
        'aws asynchronous management-tools',
        SERVICE_ICONS.eventbridge,
      ),
      option('s3', 'S3', 'aws asynchronous storage', SERVICE_ICONS.s3),
      option(
        'scheduler',
        'Scheduler',
        'aws schedule cron time recurring eventbridge scheduler',
        SERVICE_ICONS.eventbridge,
      ),
      option(
        'sns',
        'SNS',
        'aws asynchronous messaging notifications pub-sub push',
        SERVICE_ICONS.sns,
      ),
      option('sqs', 'SQS', 'aws event-source-mapping polling queue', SERVICE_ICONS.sqs),
    ],
  },
  {
    label: 'Real-time/streaming data',
    options: [
      option('mq', 'Amazon MQ', 'aws event-source-mapping messaging RabbitMQ'),
      option(
        'dynamodb',
        'DynamoDB',
        'aws database event-source-mapping nosql polling',
        SERVICE_ICONS.dynamodb,
      ),
      option(
        'kinesis',
        'Kinesis',
        'aws analytics event-source-mapping polling streaming',
        SERVICE_ICONS.kinesis,
      ),
      option('kafka', 'MSK', 'aws cluster event-source-mapping Kafka polling streaming'),
    ],
  },
];

/** "SQS" for "sqs"; the value itself for a source that is not offered. */
export function triggerSourceLabel(source: string): string {
  const options = TRIGGER_SOURCE_GROUPS.flatMap((group) => group.options);
  return options.find(({ value }) => value === source)?.label ?? source;
}
