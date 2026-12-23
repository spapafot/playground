import { getJsonErrorText } from '../../../utils/json';
import { validatePrivateAddress } from '../components/cidr';
import type { SubnetSummary } from '../subnets/subnet-types';
import type { VpcDetail } from '../vpcs/vpcs-types';
import type {
  CreateEndpointInput,
  EndpointIpAddressType,
  EndpointService,
  EndpointType,
} from './endpoints-api';

/** The "Type" of the create form. The endpoint's own type comes from the chosen service. */
export type EndpointCategory = 'aws-services' | 'instance-connect' | 'other-services';

export interface SubnetChoice {
  subnetId: string;
  /** Empty lets EC2 pick an address. */
  ipv4Address: string;
}

export interface PolicyDraft {
  isCustom: boolean;
  text: string;
}

export interface EndpointDraft {
  category: EndpointCategory;
  service: EndpointService | null;
  vpcId: string | null;
  routeTableIds: string[];
  /** At most one per Availability Zone; types with one subnet use the first. */
  subnets: SubnetChoice[];
  securityGroupIds: string[];
  privateDnsEnabled: boolean;
  preserveClientIp: boolean;
  ipAddressType: EndpointIpAddressType;
  policy: PolicyDraft;
}

export interface EndpointErrors {
  service?: string;
  vpcId?: string;
  subnets?: string;
  /** By subnet ID. */
  ipv4Addresses: Record<string, string>;
  ipAddressType?: string;
  privateDns?: string;
  policy?: string;
}

export const NEW_POLICY_TEXT = JSON.stringify(
  { Statement: [{ Effect: 'Allow', Principal: '*', Action: '*', Resource: '*' }] },
  null,
  2,
);

export const EMPTY_ENDPOINT_DRAFT: EndpointDraft = {
  category: 'aws-services',
  service: null,
  vpcId: null,
  routeTableIds: [],
  subnets: [],
  securityGroupIds: [],
  privateDnsEnabled: true,
  preserveClientIp: false,
  ipAddressType: 'ipv4',
  policy: { isCustom: false, text: NEW_POLICY_TEXT },
};

/** What the form creates, or null while no service is chosen. */
export function endpointTypeOf(draft: EndpointDraft): EndpointType | null {
  if (draft.category === 'instance-connect') return 'InstanceConnect';
  return (draft.service?.serviceType as EndpointType | null | undefined) ?? null;
}

/** Call it with valid JSON only. */
function isJsonObject(text: string): boolean {
  const value: unknown = JSON.parse(text);
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validatePolicy({ isCustom, text }: PolicyDraft): string | undefined {
  if (!isCustom) return undefined;
  if (!text.trim()) return 'Enter a policy.';
  return getJsonErrorText(text) ?? (isJsonObject(text) ? undefined : 'Enter a JSON object.');
}

function validateAddresses(
  choices: readonly SubnetChoice[],
  subnets: readonly SubnetSummary[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { subnetId, ipv4Address } of choices) {
    if (!ipv4Address.trim()) continue;
    const cidrBlock = subnets.find((subnet) => subnet.subnetId === subnetId)?.cidrBlock ?? null;
    const error = validatePrivateAddress(ipv4Address.trim(), cidrBlock);
    if (error) errors[subnetId] = error;
  }
  return errors;
}

/** An endpoint with IPv6 addresses needs an IPv6 block in each of its subnets. */
function ipAddressTypeError(
  draft: EndpointDraft,
  subnets: readonly SubnetSummary[],
): string | undefined {
  if (draft.ipAddressType === 'ipv4') return undefined;
  const withoutIpv6 = draft.subnets.find(({ subnetId }) =>
    subnets.some((subnet) => subnet.subnetId === subnetId && subnet.ipv6CidrBlock === null),
  );
  return withoutIpv6 && `The subnet ${withoutIpv6.subnetId} has no IPv6 CIDR block.`;
}

/** Private DNS names resolve only in a VPC with both DNS settings on. */
export function privateDnsError(vpc: VpcDetail | undefined): string | undefined {
  if (!vpc || (vpc.dnsResolution && vpc.dnsHostnames)) return undefined;
  return 'Turn on DNS resolution and DNS hostnames in the VPC first.';
}

/** Interface endpoints can have fixed IPv4 addresses, unless they only have IPv6 ones. */
export function takesIpv4Addresses(draft: EndpointDraft): boolean {
  return endpointTypeOf(draft) === 'Interface' && draft.ipAddressType !== 'ipv6';
}

export function usesPrivateDns(draft: EndpointDraft): boolean {
  return draft.privateDnsEnabled && draft.service?.hasPrivateDnsName === true;
}

export function validateEndpoint(
  draft: EndpointDraft,
  vpc: VpcDetail | undefined,
  subnets: readonly SubnetSummary[],
): EndpointErrors {
  const type = endpointTypeOf(draft);
  const vpcId = draft.vpcId ? undefined : 'Choose a VPC.';
  if (type === null) return { service: 'Choose a service.', vpcId, ipv4Addresses: {} };
  if (type === 'Gateway') {
    return { vpcId, ipv4Addresses: {}, policy: policyOf(draft).error };
  }
  const isInterface = type === 'Interface';
  return {
    vpcId,
    subnets:
      draft.subnets.length > 0
        ? undefined
        : isInterface
          ? 'Choose at least one subnet.'
          : 'Choose a subnet.',
    ipv4Addresses: takesIpv4Addresses(draft) ? validateAddresses(draft.subnets, subnets) : {},
    ipAddressType: ipAddressTypeError(draft, subnets),
    privateDns: isInterface && usesPrivateDns(draft) ? privateDnsError(vpc) : undefined,
    policy: isInterface ? policyOf(draft).error : undefined,
  };
}

/** The custom policy to send, for services that take one. */
function policyOf(draft: EndpointDraft): { document?: string; error?: string } {
  if (!draft.service?.supportsPolicy || !draft.policy.isCustom) return {};
  return { document: draft.policy.text, error: validatePolicy(draft.policy) };
}

export function hasEndpointErrors({ ipv4Addresses, ...errors }: EndpointErrors): boolean {
  return Object.values(errors).some(Boolean) || Object.keys(ipv4Addresses).length > 0;
}

/** Call it with a valid draft only. */
export function toCreateInput(
  draft: EndpointDraft,
  nameAndTags: Pick<CreateEndpointInput, 'name' | 'tags'>,
): CreateEndpointInput {
  const subnetId = draft.subnets[0]?.subnetId ?? '';
  const { ipAddressType, securityGroupIds } = draft;
  const service = {
    ...nameAndTags,
    vpcId: draft.vpcId ?? '',
    serviceName: draft.service?.serviceName ?? '',
  };
  switch (endpointTypeOf(draft)) {
    case 'InstanceConnect':
      return {
        type: 'InstanceConnect',
        ...nameAndTags,
        subnetId,
        securityGroupIds,
        preserveClientIp: draft.preserveClientIp,
        ipAddressType,
      };
    case 'GatewayLoadBalancer':
      return { type: 'GatewayLoadBalancer', ...service, subnetId, ipAddressType };
    case 'Interface':
      return {
        type: 'Interface',
        ...service,
        subnets: draft.subnets.map((choice) => ({
          subnetId: choice.subnetId,
          ipv4Address: (takesIpv4Addresses(draft) && choice.ipv4Address.trim()) || undefined,
        })),
        securityGroupIds,
        privateDnsEnabled: usesPrivateDns(draft),
        ipAddressType,
        policyDocument: policyOf(draft).document,
      };
    default:
      return {
        type: 'Gateway',
        ...service,
        routeTableIds: draft.routeTableIds,
        policyDocument: policyOf(draft).document,
      };
  }
}
