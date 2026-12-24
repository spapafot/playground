import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { NameAndTagsInput } from '../components/CreateResourceForm';
import { createResourceApi } from '../resource-api';

export type MirrorTargetType =
  'network-interface' | 'network-load-balancer' | 'gateway-load-balancer-endpoint';

/** Mirrors TrafficMirrorTargetSummary of /api/vpc/traffic-mirror-targets. */
export interface TrafficMirrorTargetSummary {
  trafficMirrorTargetId: string;
  name: string | null;
  description: string | null;
  /** A MirrorTargetType. */
  targetType: string | null;
  /** The ID of the interface or endpoint, or the ARN of the load balancer. */
  resourceId: string | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface TrafficMirrorTargetSettings {
  description?: string;
  targetType: MirrorTargetType;
  resourceId: string;
}

export const targetsApi = createResourceApi<
  TrafficMirrorTargetSummary,
  TrafficMirrorTargetSettings & NameAndTagsInput
>({
  segment: 'traffic-mirror-targets',
  singular: 'trafficMirrorTarget',
  plural: 'trafficMirrorTargets',
});
