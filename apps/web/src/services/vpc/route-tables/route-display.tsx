import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { RouterLink } from '../../../components/RouterLink';
import { formatStateLabel, MISSING_VALUE } from '../../ec2/ec2-format';
import { ec2Paths } from '../../ec2/ec2-paths';
import {
  egressOnlyGatewayPaths,
  endpointPaths,
  natGatewayPaths,
  peeringConnectionPaths,
  prefixListPaths,
  transitGatewayPaths,
  virtualPrivateGatewayPaths,
  vpcPaths,
} from '../vpc-paths';
import type { RouteSummary } from './route-table-types';

const ROUTE_STATE_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  active: 'success',
  blackhole: 'error',
};

const TARGET_PATHS: Readonly<Record<string, (id: string) => string>> = {
  'internet-gateway': vpcPaths.internetGateway,
  'egress-only-internet-gateway': egressOnlyGatewayPaths.details,
  'peering-connection': peeringConnectionPaths.details,
  'nat-gateway': natGatewayPaths.details,
  'virtual-private-gateway': virtualPrivateGatewayPaths.details,
  'transit-gateway': transitGatewayPaths.details,
  'gateway-endpoint': endpointPaths.details,
  'gateway-load-balancer-endpoint': endpointPaths.details,
  'network-interface': ec2Paths.networkInterface,
  instance: ec2Paths.instance,
};

/** The route's destination: a block, or a prefix list as a link. */
export function RouteDestination({
  route,
}: {
  route: Pick<RouteSummary, 'destination' | 'destinationType'>;
}) {
  const { destination, destinationType } = route;
  if (destinationType !== 'prefix-list') return <>{destination}</>;
  return <RouterLink href={prefixListPaths.details(destination)}>{destination}</RouterLink>;
}

/** The route's target, linked where Playground has a page for it ("local" stays text). */
export function RouteTarget({ route }: { route: Pick<RouteSummary, 'targetId' | 'targetType'> }) {
  const { targetId, targetType } = route;
  if (!targetId) return <>{MISSING_VALUE}</>;
  const toPath = TARGET_PATHS[targetType ?? ''];
  if (!toPath) return <>{targetId}</>;
  return <RouterLink href={toPath(targetId)}>{targetId}</RouterLink>;
}

/** "Active" or "Blackhole", as captured. */
export function RouteStatus({ state }: { state: string | null }) {
  if (!state) return <>{MISSING_VALUE}</>;
  return (
    <StatusIndicator type={ROUTE_STATE_TYPES[state] ?? 'info'}>
      {formatStateLabel(state)}
    </StatusIndicator>
  );
}

/** "CreateRouteTable" reads "Create Route Table", as captured. */
export function formatRouteOrigin(origin: string | null): string {
  if (!origin) return MISSING_VALUE;
  return origin.replace(/([a-z])([A-Z])/g, '$1 $2');
}
