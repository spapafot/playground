import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { dynamodbPaths } from '../../dynamodb/dynamodb-paths';
import { ecsPaths } from '../../ecs/ecs-paths';
import { iamPaths } from '../../iam/iam-paths';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { snsPaths } from '../../sns/sns-paths';
import { sqsPaths } from '../../sqs/sqs-paths';
import { resourceNameFromArn } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';

const SERVICE_SEGMENT = 2;

/** The Playground page of a resource, or null when Playground has none. */
export function resourceHref(arn: string): string | null {
  const name = resourceNameFromArn(arn);
  switch (arn.split(':')[SERVICE_SEGMENT]) {
    case 'sqs':
      return sqsPaths.queue(name);
    case 'sns':
      return snsPaths.topic(arn);
    case 'lambda':
      return lambdaPaths.function(name);
    case 'dynamodb':
      return dynamodbPaths.table(name);
    case 'logs':
      return cloudwatchPaths.logGroup(name);
    case 'iam':
      return iamPaths.role(name);
    case 'ecs':
      return arn.includes(':cluster/') ? ecsPaths.cluster(name) : null;
    case 'events':
      if (arn.includes(':event-bus/')) return eventbridgePaths.eventBus(name);
      if (arn.includes(':api-destination/')) return eventbridgePaths.apiDestination(name);
      return arn.includes(':connection/') ? eventbridgePaths.connection(name) : null;
    default:
      return null;
  }
}
