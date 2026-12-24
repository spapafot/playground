import { formatValue } from '../../ec2/ec2-format';
import { isGoneResource } from '../components/gone-resource';
import type { EndpointIpAddressType, EndpointSummary, EndpointType } from './endpoints-api';

const TYPE_LABELS: Readonly<Record<EndpointType, string>> = {
  Gateway: 'Gateway',
  Interface: 'Interface',
  GatewayLoadBalancer: 'Gateway Load Balancer',
  InstanceConnect: 'EC2 Instance Connect Endpoint',
};

export const IP_ADDRESS_TYPE_LABELS: Readonly<Record<EndpointIpAddressType, string>> = {
  ipv4: 'IPv4',
  ipv6: 'IPv6',
  dualstack: 'Dualstack',
};

const CHANGING_STATES = new Set([
  'pending',
  'deleting',
  'create-in-progress',
  'update-in-progress',
  'delete-in-progress',
]);

export function formatEndpointType(type: string | null): string {
  return formatValue(TYPE_LABELS[type as EndpointType] ?? type);
}

/** What the policy of an endpoint does, on every page that shows or takes one. */
export function describePolicy(endpointType: string | null): string {
  const description = 'Controls the access to the service through this endpoint.';
  return endpointType === 'Interface'
    ? `${description} The emulator stores the policy of an interface endpoint without applying it.`
    : description;
}

export function formatIpAddressType(type: string | null): string {
  return formatValue(IP_ADDRESS_TYPE_LABELS[type as EndpointIpAddressType] ?? type);
}

const ENDPOINT_SERVICE_ID_PATTERN = /vpce-svc-[0-9a-f]+$/;

/** The ID in "com.amazonaws.vpce.us-east-1.vpce-svc-0abc", or null for a service of AWS. */
export function endpointServiceIdOf(serviceName: string | null): string | null {
  return serviceName?.match(ENDPOINT_SERVICE_ID_PATTERN)?.[0] ?? null;
}

export function isEndpointChanging(endpoint: EndpointSummary): boolean {
  return CHANGING_STATES.has(endpoint.state?.toLowerCase() ?? '');
}

/** Deleted Instance Connect endpoints stay listed and take no more changes. */
export function isEndpointGone(endpoint: EndpointSummary): boolean {
  return isGoneResource(endpoint);
}

interface PolicyStatement {
  Effect?: unknown;
  Principal?: unknown;
  Action?: unknown;
  Resource?: unknown;
  Condition?: unknown;
}

/** Whether a policy allows everything, as the one an endpoint starts with. */
export function isFullAccessPolicy(policyDocument: string | null): boolean {
  if (policyDocument === null) return true;
  try {
    const { Statement } = JSON.parse(policyDocument) as { Statement?: PolicyStatement[] };
    if (!Array.isArray(Statement) || Statement.length !== 1) return false;
    const [statement] = Statement;
    return (
      statement?.Effect === 'Allow' &&
      [statement.Principal, statement.Action, statement.Resource].every((part) => part === '*') &&
      statement.Condition === undefined
    );
  } catch {
    return false;
  }
}

/** The policy as indented JSON, or as it is when it does not parse. */
export function formatPolicy(policyDocument: string): string {
  try {
    return JSON.stringify(JSON.parse(policyDocument), null, 2);
  } catch {
    return policyDocument;
  }
}
