import type { ResourceOptionType } from '../../components/ResourceArnField';
import type { PollerSource } from '../poller-form';

export interface PollerSourceTexts {
  /** The source in "In order to read from the ... trigger". */
  name: string;
  label: string;
  description: string;
  arnPattern: RegExp;
  errorText: string;
  /** Null for a data stream, which has a field of its own, and where the ARN can only be typed. */
  optionType: ResourceOptionType | null;
}

export const POLLER_SOURCE_TEXTS: Record<PollerSource, PollerSourceTexts> = {
  sqs: {
    name: 'SQS',
    label: 'SQS queue',
    description: 'Choose or enter the ARN of an SQS queue.',
    arnPattern: /^arn:aws:sqs:/,
    errorText: 'Enter the ARN of an SQS queue.',
    optionType: 'queues',
  },
  dynamodb: {
    name: 'DynamoDB',
    label: 'DynamoDB table',
    description:
      'Choose a DynamoDB table or enter the ARN of its stream. Only tables with a stream are listed.',
    arnPattern: /^arn:aws:dynamodb:.+\/stream\/.+/,
    errorText: 'Choose a table with a stream, or enter the ARN of a DynamoDB stream.',
    optionType: 'table-streams',
  },
  kinesis: {
    name: 'Kinesis',
    label: 'Kinesis stream',
    description: 'Choose a stream or enter its ARN.',
    arnPattern: /^arn:aws:kinesis:/,
    errorText: 'Enter the ARN of a Kinesis stream.',
    optionType: null,
  },
  kafka: {
    name: 'MSK',
    label: 'MSK cluster',
    description: 'Enter the ARN of a provisioned MSK cluster.',
    arnPattern: /^arn:aws:kafka:/,
    errorText: 'Enter the ARN of an MSK cluster.',
    optionType: null,
  },
  mq: {
    name: 'MQ',
    label: 'Amazon MQ broker',
    description: 'Enter the ARN of a RabbitMQ broker.',
    arnPattern: /^arn:aws:mq:/,
    errorText: 'Enter the ARN of an Amazon MQ broker.',
    optionType: null,
  },
};
