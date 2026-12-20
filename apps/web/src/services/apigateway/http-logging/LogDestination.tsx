import { RouterLink } from '../../../components/RouterLink';
import { apigatewayPaths } from '../apigateway-paths';
import { logGroupNameFromArn } from './access-log-model';

/** A log group ARN as a link to the log group, or as text when it is not a log group ARN. */
export function LogDestination({ arn }: { arn: string }) {
  const name = logGroupNameFromArn(arn);
  if (name === null) return <>{arn}</>;
  return <RouterLink href={apigatewayPaths.logGroup(name)}>{name}</RouterLink>;
}
