import { isIpAddress, isIpv4 } from '../records/ip-address';
import type { RecordType, TestQuery } from '../route53-types';

export interface TestFormValues {
  subdomain: string;
  type: RecordType;
  resolverIp: string;
  clientSubnetIp: string;
  clientSubnetMask: string;
}

export type TestFormErrors = Partial<Record<keyof TestFormValues, string>>;

export const EMPTY_TEST: TestFormValues = {
  subdomain: '',
  type: 'A',
  resolverIp: '',
  clientSubnetIp: '',
  clientSubnetMask: '',
};

const IP_MESSAGE = 'Enter an IPv4 or IPv6 address.';
const MAX_IPV4_BITS = 32;
const MAX_IPV6_BITS = 128;

function validateMask(mask: string, subnetIp: string): string | undefined {
  if (!mask) return undefined;
  if (!subnetIp) return 'Enter an EDNS0 client subnet IP for the subnet mask.';
  const bits = isIpv4(subnetIp) ? MAX_IPV4_BITS : MAX_IPV6_BITS;
  return /^\d+$/.test(mask) && Number(mask) <= bits
    ? undefined
    : `Enter a whole number between 0 and ${bits}.`;
}

export function validateTest(values: TestFormValues): TestFormErrors {
  const [resolverIp, clientSubnetIp] = [values.resolverIp.trim(), values.clientSubnetIp.trim()];
  const maskError = validateMask(values.clientSubnetMask.trim(), clientSubnetIp);
  return {
    ...(/\s/.test(values.subdomain.trim()) && {
      subdomain: 'The record name cannot have a blank in it.',
    }),
    ...(resolverIp && !isIpAddress(resolverIp) && { resolverIp: IP_MESSAGE }),
    ...(clientSubnetIp && !isIpAddress(clientSubnetIp) && { clientSubnetIp: IP_MESSAGE }),
    ...(maskError && { clientSubnetMask: maskError }),
  };
}

export function toTestQuery(values: TestFormValues, recordName: string): TestQuery {
  return {
    recordName,
    recordType: values.type,
    resolverIp: values.resolverIp.trim() || undefined,
    clientSubnetIp: values.clientSubnetIp.trim() || undefined,
    clientSubnetMask: values.clientSubnetMask.trim() || undefined,
  };
}
