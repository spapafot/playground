import type { ElasticIpSummary } from './elastic-ip-types';

/** An Elastic IP address that is not associated. */
export function createElasticIp(overrides: Partial<ElasticIpSummary> = {}): ElasticIpSummary {
  return {
    allocationId: 'eipalloc-0000000000000000a',
    publicIp: '54.0.0.10',
    name: null,
    domain: 'vpc',
    associationId: null,
    instanceId: null,
    networkInterfaceId: null,
    networkInterfaceOwnerId: null,
    privateIpAddress: null,
    networkBorderGroup: 'us-east-1',
    publicIpv4Pool: 'amazon',
    reverseDnsRecord: null,
    reverseDnsUpdateStatus: null,
    transfer: null,
    tags: [],
    ...overrides,
  };
}
