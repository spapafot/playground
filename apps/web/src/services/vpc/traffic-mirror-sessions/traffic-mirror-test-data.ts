import type { NetworkInterfaceSummary } from '../../ec2/network-interfaces/network-interface-types';
import type { TrafficMirrorFilterSummary } from '../traffic-mirror-filters/filters-api';
import type { TrafficMirrorTargetSummary } from '../traffic-mirror-targets/targets-api';
import type { TrafficMirrorSessionSummary } from './sessions-api';

/** Shared by the tests of the three Traffic Mirroring areas. */
export const TARGET_ID = 'tmt-0aaa';
export const FILTER_ID = 'tmf-0aaa';
export const SESSION_ID = 'tms-0aaa';
export const SOURCE_ID = 'eni-0aaa';
export const MONITOR_ID = 'eni-0bbb';
export const INTERFACES_API = '/api/ec2/network-interfaces';
export const TARGETS_API = '/api/vpc/traffic-mirror-targets';
export const FILTERS_API = '/api/vpc/traffic-mirror-filters';
export const SESSIONS_API = '/api/vpc/traffic-mirror-sessions';

export function networkInterface(
  networkInterfaceId: string,
  overrides: Partial<NetworkInterfaceSummary> = {},
): NetworkInterfaceSummary {
  return {
    networkInterfaceId,
    name: null,
    description: '',
    interfaceType: 'interface',
    status: 'available',
    subnetId: 'subnet-0aaa',
    vpcId: 'vpc-0aaa',
    availabilityZone: 'us-east-1a',
    groups: [],
    attachment: null,
    macAddress: null,
    privateIpAddress: '10.0.1.10',
    privateDnsName: null,
    secondaryPrivateIpAddresses: [],
    publicIp: null,
    publicDnsName: null,
    publicHostnameType: null,
    allocationId: null,
    associationId: null,
    ipv6Addresses: [],
    ipv4Prefixes: [],
    ipv6Prefixes: [],
    idleTimeouts: { tcpEstablished: null, udpStream: null, udp: null },
    ownerId: '000000000000',
    requesterManaged: false,
    sourceDestCheck: true,
    tags: [],
    ...overrides,
  };
}

export function mirrorTarget(
  overrides: Partial<TrafficMirrorTargetSummary> = {},
): TrafficMirrorTargetSummary {
  return {
    trafficMirrorTargetId: TARGET_ID,
    name: 'monitor',
    description: null,
    targetType: 'network-interface',
    resourceId: MONITOR_ID,
    ownerId: '000000000000',
    tags: [{ key: 'Name', value: 'monitor' }],
    ...overrides,
  };
}

export function mirrorFilter(
  overrides: Partial<TrafficMirrorFilterSummary> = {},
): TrafficMirrorFilterSummary {
  return {
    trafficMirrorFilterId: FILTER_ID,
    name: 'web',
    description: null,
    mirrorsAmazonDns: false,
    inboundRules: [],
    outboundRules: [],
    tags: [],
    ...overrides,
  };
}

export function mirrorSession(
  overrides: Partial<TrafficMirrorSessionSummary> = {},
): TrafficMirrorSessionSummary {
  return {
    trafficMirrorSessionId: SESSION_ID,
    name: 'web',
    description: null,
    networkInterfaceId: SOURCE_ID,
    trafficMirrorTargetId: TARGET_ID,
    trafficMirrorFilterId: FILTER_ID,
    sessionNumber: 1,
    virtualNetworkId: 7,
    packetLength: 100,
    ownerId: '000000000000',
    tags: [],
    ...overrides,
  };
}
