import { RouterLink } from '../../../components/RouterLink';
import { ec2Paths } from '../../ec2/ec2-paths';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { ResourceLink } from '../components/network-links';
import { endpointPaths } from '../vpc-paths';
import { loadBalancerName } from './target-types';
import type { TrafficMirrorTargetSummary } from './targets-api';

/** The interface, load balancer or endpoint behind a target, as a link to its page. */
export function TargetResourceLink({
  targetType,
  resourceId,
}: Pick<TrafficMirrorTargetSummary, 'targetType' | 'resourceId'>) {
  if (!resourceId) return <>{MISSING_VALUE}</>;
  if (targetType === 'network-interface') {
    return <RouterLink href={ec2Paths.networkInterface(resourceId)}>{resourceId}</RouterLink>;
  }
  if (targetType === 'network-load-balancer') {
    const name = loadBalancerName(resourceId);
    return <RouterLink href={ec2Paths.loadBalancer(name)}>{name}</RouterLink>;
  }
  return <ResourceLink paths={endpointPaths} id={resourceId} />;
}
