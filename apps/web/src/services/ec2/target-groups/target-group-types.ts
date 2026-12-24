/** Mirrors of the DTOs of /api/ec2/target-groups. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type TargetType = 'instance' | 'ip' | 'lambda' | 'alb';

export interface TargetGroupLoadBalancer {
  arn: string;
  name: string;
  /** application, network or gateway */
  type: string | null;
}

export interface TargetGroupHealthCheck {
  enabled: boolean;
  protocol: string | null;
  /** "traffic-port" or a port number as text. */
  port: string | null;
  path: string | null;
  healthyThreshold: number | null;
  unhealthyThreshold: number | null;
  timeout: number | null;
  interval: number | null;
  successCodes: string | null;
}

export interface TargetGroupSummary {
  name: string;
  arn: string;
  targetType: string | null;
  protocol: string | null;
  port: number | null;
  protocolVersion: string | null;
  ipAddressType: string | null;
  vpcId: string | null;
  /** The target optimizer's port, or null when the optimizer is off. */
  targetControlPort: number | null;
  loadBalancers: TargetGroupLoadBalancer[];
  healthCheck: TargetGroupHealthCheck;
}

export interface RegisteredTarget {
  id: string;
  port: number | null;
  availabilityZone: string | null;
  /** initial, healthy, unhealthy, unused, draining, unavailable */
  state: string | null;
  reason: string | null;
  description: string | null;
}

export interface TargetInput {
  id: string;
  port?: number;
}

export interface HealthCheckInput {
  /** Only Lambda target groups can turn their health checks off. */
  enabled?: boolean;
  /** Left out for Lambda target groups, as is the port. */
  protocol?: string;
  port?: string;
  path?: string;
  healthyThreshold: number;
  unhealthyThreshold: number;
  timeout: number;
  interval: number;
  successCodes?: string;
}

export interface CreateTargetGroupInput {
  name: string;
  targetType: TargetType;
  protocol?: string;
  port?: number;
  protocolVersion?: string;
  ipAddressType?: 'ipv4' | 'ipv6';
  vpcId?: string;
  healthCheck?: HealthCheckInput;
  targetControlPort?: number;
  tags: Ec2Tag[];
  targets: TargetInput[];
}
