import { containsCidr, parseIpv4Address, parseIpv4Cidr } from '../components/cidr';
import { containsIpv6Cidr, parseIpv6Address, parseIpv6Cidr } from '../components/ipv6-cidr';
import type { CustomerGatewaySettings } from './customer-gateways-api';

export interface CustomerGatewayDraft {
  bgpAsn: string;
  ipAddress: string;
  certificateArn: string;
  deviceName: string;
}

export type CustomerGatewayErrors = Partial<Record<keyof CustomerGatewayDraft, string>>;

const DEFAULT_BGP_ASN = '65000';
const MAX_ASN = 4_294_967_294;
const MAX_DEVICE_NAME_LENGTH = 255;
const CERTIFICATE_ARN_PATTERN = /^arn:aws[\w-]*:acm:[^:]+:\d{12}:certificate\/.+$/;

// Unspecified, loopback, link-local, multicast and reserved: no device has such an address
const NO_DEVICE_IPV4 = [
  '0.0.0.0/8',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '224.0.0.0/4',
  '240.0.0.0/4',
].map((block) => parseIpv4Cidr(block)!);
const NO_DEVICE_IPV6 = ['::/128', '::1/128', 'fe80::/10', 'ff00::/8'].map((block) =>
  parseIpv6Cidr(block)!,
);
const IPV4_BITS = 32;
const IPV6_BITS = 128;

export const EMPTY_CUSTOMER_GATEWAY: CustomerGatewayDraft = {
  bgpAsn: DEFAULT_BGP_ASN,
  ipAddress: '',
  certificateArn: '',
  deviceName: '',
};

function isAsn(text: string): boolean {
  return /^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= MAX_ASN;
}

function ipAddressError(ipAddress: string, hasCertificate: boolean): string | undefined {
  if (!ipAddress && hasCertificate) return undefined;
  const ipv4 = parseIpv4Address(ipAddress);
  const ipv6 = parseIpv6Address(ipAddress);
  if (ipv4 === null && ipv6 === null) {
    return 'Enter an IP address such as 203.0.113.10, or a certificate ARN below.';
  }
  const isNoDevice =
    (ipv4 !== null &&
      NO_DEVICE_IPV4.some((block) => containsCidr(block, { address: ipv4, prefix: IPV4_BITS }))) ||
    (ipv6 !== null &&
      NO_DEVICE_IPV6.some((block) =>
        containsIpv6Cidr(block, { address: ipv6, prefix: IPV6_BITS }),
      ));
  return isNoDevice
    ? 'Enter the address of a device, not a loopback, link-local, multicast or reserved address.'
    : undefined;
}

export function validateCustomerGateway(draft: CustomerGatewayDraft): CustomerGatewayErrors {
  const certificateArn = draft.certificateArn.trim();
  return {
    bgpAsn: isAsn(draft.bgpAsn.trim()) ? undefined : `Enter a whole number from 1 to ${MAX_ASN}.`,
    ipAddress: ipAddressError(draft.ipAddress.trim(), certificateArn !== ''),
    certificateArn:
      certificateArn && !CERTIFICATE_ARN_PATTERN.test(certificateArn)
        ? 'Enter the ARN of an ACM certificate.'
        : undefined,
    deviceName:
      draft.deviceName.trim().length > MAX_DEVICE_NAME_LENGTH
        ? `Enter up to ${MAX_DEVICE_NAME_LENGTH} characters.`
        : undefined,
  };
}

/** Null while a field is invalid. */
export function toCustomerGatewaySettings(
  draft: CustomerGatewayDraft,
): CustomerGatewaySettings | null {
  if (Object.values(validateCustomerGateway(draft)).some(Boolean)) return null;
  return {
    bgpAsn: Number(draft.bgpAsn.trim()),
    ipAddress: draft.ipAddress.trim() || undefined,
    certificateArn: draft.certificateArn.trim() || undefined,
    deviceName: draft.deviceName.trim() || undefined,
  };
}
