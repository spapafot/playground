/** Mirrors of the DTOs of /api/ec2/dashboard (apps/api/src/services/ec2/dashboard). */

export interface ResourceCounts {
  runningInstances: number;
  /** Every instance that is not terminated. */
  instances: number;
  autoScalingGroups: number;
  /** Capacity Reservations that have not ended. */
  capacityReservations: number;
  /** Hosts that are not released. */
  dedicatedHosts: number;
  elasticIps: number;
  keyPairs: number;
  /** Application, Network and Gateway Load Balancers plus Classic Load Balancers. */
  loadBalancers: number;
  placementGroups: number;
  securityGroups: number;
  /** Snapshots owned by this account. */
  snapshots: number;
  volumes: number;
}

export interface AccountAttributes {
  defaultVpcId: string | null;
}
