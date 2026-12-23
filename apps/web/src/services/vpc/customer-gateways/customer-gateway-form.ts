import { parseIpv4Address } from '../components/cidr';
import { parseIpv6Address } from '../components/ipv6-cidr';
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
  const isAddress = parseIpv4Address(ipAddress) !== null || parseIpv6Address(ipAddress) !== null;
  return isAddress
    ? undefined
    : 'Enter an IP address such as 203.0.113.10, or a certificate ARN below.';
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
