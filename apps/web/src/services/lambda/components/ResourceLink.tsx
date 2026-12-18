import { RouterLink } from '../../../components/RouterLink';
import { describeResource } from '../resource-links';

/** "SQS: orders", linked to the resource's page when Playground has one. */
export function ResourceLink({ arn }: { arn: string }) {
  const resource = describeResource(arn);
  if (!resource) return <>{arn}</>;
  return (
    <span>
      <b>{resource.serviceName}: </b>
      {resource.href ? (
        <RouterLink href={resource.href}>{resource.name}</RouterLink>
      ) : (
        resource.name
      )}
    </span>
  );
}
