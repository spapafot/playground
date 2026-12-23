import type {
  NetworkInterfaceAttachment,
  NetworkInterfaceSummary,
} from './network-interface-types';

/** The attachment of a primary network interface. */
export function createAttachment(
  overrides: Partial<NetworkInterfaceAttachment> = {},
): NetworkInterfaceAttachment {
  return {
    attachmentId: 'eni-attach-0a',
    instanceId: 'i-0000000000000000a',
    deviceIndex: 0,
    status: 'attached',
    deleteOnTermination: true,
    attachTime: '2026-11-15T10:00:00.000Z',
    enaExpress: false,
    enaExpressUdp: false,
    enaQueueCount: null,
    ...overrides,
  };
}

/** A network interface that is not attached. */
export function createNetworkInterface(
  overrides: Partial<NetworkInterfaceSummary> = {},
): NetworkInterfaceSummary {
  return {
    networkInterfaceId: 'eni-0000000000000000a',
    name: null,
    description: '',
    interfaceType: 'interface',
    status: 'available',
    subnetId: 'subnet-00000000000000007',
    vpcId: 'vpc-00000000000000001',
    availabilityZone: 'us-east-1a',
    groups: [],
    attachment: null,
    macAddress: '02:00:00:00:00:01',
    privateIpAddress: '172.31.0.5',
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
