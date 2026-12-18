import { SERVICE_ICONS, type ServiceIconRef } from '../../components/service-icons';
import { externalPaths } from './lambda-paths';

/** How Lambda's pages show a resource of another service: its icon, name and page. */
export interface ResourceReference {
  /** The console's name for the service, for example "SQS". */
  serviceName: string;
  name: string;
  /** Services Playground has no pages for have neither an icon nor a page. */
  icon: ServiceIconRef | null;
  href: string | null;
}

const ARN_SERVICE_INDEX = 2;
const ARN_RESOURCE_INDEX = 5;

function afterFirst(text: string, separator: string): string {
  const index = text.indexOf(separator);
  return index < 0 ? text : text.slice(index + separator.length);
}

type Describe = (resource: string, arn: string) => ResourceReference;

/** By the service in the ARN; the resource is everything after the account. */
const DESCRIBERS = new Map<string, Describe>([
  [
    'sqs',
    (name) => ({
      serviceName: 'SQS',
      name,
      icon: SERVICE_ICONS.sqs,
      href: externalPaths.sqsQueue(name),
    }),
  ],
  [
    'sns',
    (name, arn) => ({
      serviceName: 'SNS',
      name,
      icon: SERVICE_ICONS.sns,
      href: externalPaths.snsTopic(arn),
    }),
  ],
  [
    'lambda',
    (resource) => {
      // "function:<name>" or "function:<name>:<qualifier>"
      const name = afterFirst(resource, ':');
      return {
        serviceName: 'Lambda',
        name,
        icon: SERVICE_ICONS.lambda,
        href: externalPaths.lambdaFunction(name.split(':')[0] ?? name),
      };
    },
  ],
  [
    'events',
    (resource) => {
      const name = afterFirst(resource, '/');
      return {
        serviceName: 'EventBridge',
        name,
        icon: SERVICE_ICONS.eventbridge,
        href: resource.startsWith('event-bus/') ? externalPaths.eventBus(name) : null,
      };
    },
  ],
  [
    's3',
    (name) => ({
      serviceName: 'S3',
      name,
      icon: SERVICE_ICONS.s3,
      href: externalPaths.s3Bucket(name),
    }),
  ],
  [
    'dynamodb',
    (resource) => {
      // "table/<name>/stream/<timestamp>"
      const name = resource.split('/')[1] ?? resource;
      return {
        serviceName: 'DynamoDB',
        name,
        icon: SERVICE_ICONS.dynamodb,
        href: externalPaths.dynamodbTable(name),
      };
    },
  ],
  [
    'iot',
    // "rule/<name>"; Playground has no AWS IoT console to link to
    (resource) => ({
      serviceName: 'AWS IoT',
      name: afterFirst(resource, '/'),
      icon: null,
      href: null,
    }),
  ],
  [
    'kinesis',
    (resource) => ({
      serviceName: 'Kinesis',
      name: afterFirst(resource, '/'),
      icon: null,
      href: null,
    }),
  ],
  [
    'kafka',
    // "cluster/<name>/<uuid>"
    (resource) => ({
      serviceName: 'MSK',
      name: resource.split('/')[1] ?? resource,
      icon: null,
      href: null,
    }),
  ],
  [
    'mq',
    // "broker:<name>:<id>"
    (resource) => ({
      serviceName: 'MQ',
      name: resource.split(':')[1] ?? resource,
      icon: null,
      href: null,
    }),
  ],
]);

/** Null for a service Lambda's pages never point at, whose ARN is then shown as it is. */
export function describeResource(arn: string): ResourceReference | null {
  const parts = arn.split(':');
  const describe = DESCRIBERS.get(parts[ARN_SERVICE_INDEX] ?? '');
  return describe ? describe(parts.slice(ARN_RESOURCE_INDEX).join(':'), arn) : null;
}

export function resourceName(arn: string): string {
  return describeResource(arn)?.name ?? arn;
}
