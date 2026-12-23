import { parseAmazonSideAsn } from '../components/amazon-side-asn';
import {
  alignCidr,
  cidrsOverlap,
  formatIpv4Cidr,
  type Ipv4Cidr,
  parseIpv4Cidr,
} from '../components/cidr';
import type { OptionItem } from '../components/OptionCheckboxes';
import { normalizeIpv6Cidr, parseIpv6Cidr } from '../components/ipv6-cidr';
import type {
  TransitGatewayOption,
  TransitGatewayOptions,
  TransitGatewaySettings,
  TransitGatewaySummary,
} from './transit-gateways-api';

export const MAX_CIDR_BLOCKS = 5;
export const MAX_DESCRIPTION_LENGTH = 255;
export const DESCRIPTION_ERROR = `Enter up to ${MAX_DESCRIPTION_LENGTH} characters.`;
const MAX_IPV4_PREFIX = 24;
const MAX_IPV6_PREFIX = 64;
const LINK_LOCAL: Ipv4Cidr = { address: 0xa9fe0000, prefix: 16 };

export const TRANSIT_GATEWAY_OPTIONS: ReadonlyArray<OptionItem<TransitGatewayOption>> = [
  {
    key: 'dnsSupport',
    label: 'DNS support',
    description:
      'Resolve the public DNS host names of instances in other attached VPCs to private addresses.',
  },
  {
    key: 'securityGroupReferencing',
    label: 'Security Group Referencing support',
    description: 'Inbound rules can name a security group of another attached VPC.',
  },
  {
    key: 'vpnEcmpSupport',
    label: 'VPN ECMP support',
    description: 'Spread the traffic over VPN connections that have the same routes.',
  },
  {
    key: 'defaultRouteTableAssociation',
    label: 'Default route table association',
    description: 'Associate new attachments with the default association route table.',
  },
  {
    key: 'defaultRouteTablePropagation',
    label: 'Default route table propagation',
    description: 'Propagate the routes of new attachments to the default propagation route table.',
  },
];

export interface TransitGatewayDraft {
  description: string;
  amazonSideAsn: string;
  options: TransitGatewayOptions;
  cidrBlocks: readonly string[];
}

export const NEW_TRANSIT_GATEWAY: TransitGatewayDraft = {
  description: '',
  amazonSideAsn: '',
  options: {
    dnsSupport: true,
    securityGroupReferencing: false,
    vpnEcmpSupport: true,
    defaultRouteTableAssociation: true,
    defaultRouteTablePropagation: true,
  },
  cidrBlocks: [],
};

export function toTransitGatewayDraft(gateway: TransitGatewaySummary): TransitGatewayDraft {
  return {
    description: gateway.description ?? '',
    amazonSideAsn: String(gateway.amazonSideAsn ?? ''),
    options: {
      dnsSupport: gateway.dnsSupport,
      securityGroupReferencing: gateway.securityGroupReferencing,
      vpnEcmpSupport: gateway.vpnEcmpSupport,
      defaultRouteTableAssociation: gateway.defaultRouteTableAssociation,
      defaultRouteTablePropagation: gateway.defaultRouteTablePropagation,
    },
    cidrBlocks: gateway.cidrBlocks,
  };
}

/** One spelling for equal blocks; text that is not a block stays as it is. */
function normalizeCidr(text: string): string {
  const ipv4 = parseIpv4Cidr(text);
  return ipv4 ? formatIpv4Cidr(alignCidr(ipv4)) : normalizeIpv6Cidr(text);
}

function validateSize(text: string): string | undefined {
  const ipv4 = parseIpv4Cidr(text);
  if (ipv4) {
    if (ipv4.prefix > MAX_IPV4_PREFIX) return `An IPv4 block is /${MAX_IPV4_PREFIX} or larger.`;
    return cidrsOverlap(ipv4, LINK_LOCAL)
      ? 'Enter a block outside of 169.254.0.0/16, which AWS uses itself.'
      : undefined;
  }
  const ipv6 = parseIpv6Cidr(text);
  if (!ipv6) return 'Enter a CIDR block such as 10.99.0.0/24 or 2001:db8::/64.';
  return ipv6.prefix > MAX_IPV6_PREFIX
    ? `An IPv6 block is /${MAX_IPV6_PREFIX} or larger.`
    : undefined;
}

export function validateTransitGatewayCidrs(
  cidrs: readonly string[],
): ReadonlyArray<string | undefined> {
  const blocks = cidrs.map(normalizeCidr);
  return cidrs.map(
    (cidr, index) =>
      validateSize(cidr) ??
      (blocks.indexOf(blocks[index] ?? '') < index
        ? 'This block is already in the list.'
        : undefined),
  );
}

/** Null while a field is invalid. An empty ASN is only valid for a new gateway. */
export function toTransitGatewaySettings(
  draft: TransitGatewayDraft,
): TransitGatewaySettings | null {
  const amazonSideAsn = parseAmazonSideAsn(draft.amazonSideAsn);
  if (amazonSideAsn === null && draft.amazonSideAsn.trim() !== '') return null;
  if (draft.description.length > MAX_DESCRIPTION_LENGTH) return null;
  if (validateTransitGatewayCidrs(draft.cidrBlocks).some(Boolean)) return null;
  return {
    ...draft.options,
    description: draft.description.trim(),
    ...(amazonSideAsn === null ? {} : { amazonSideAsn }),
    cidrBlocks: draft.cidrBlocks.map(normalizeCidr),
  };
}
