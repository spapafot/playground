import { BlockList } from 'node:net';
import { z } from 'zod';
import { normalizeIpv6Address } from '../vpc-cidrs.js';

const MAX_ASN = 4_294_967_294;
const MAX_DEVICE_NAME_LENGTH = 255;

/** Loopback and link-local addresses, which no device can have on the other side of a tunnel. */
const LOCAL_ADDRESSES = new BlockList();
LOCAL_ADDRESSES.addSubnet('127.0.0.0', 8);
LOCAL_ADDRESSES.addSubnet('169.254.0.0', 16);
LOCAL_ADDRESSES.addAddress('::1', 'ipv6');
LOCAL_ADDRESSES.addSubnet('fe80::', 10, 'ipv6');

function isLocalAddress(address: string): boolean {
  return LOCAL_ADDRESSES.check(address, address.includes(':') ? 'ipv6' : 'ipv4');
}

/** The settings of a new customer gateway, also inside the form of a new VPN connection. */
export const customerGatewaySettingsSchema = z
  .object({
    bgpAsn: z.number().int().min(1).max(MAX_ASN),
    ipAddress: z
      .union(
        // One spelling: EC2 compares the text to find a gateway with the same settings
        [z.ipv4(), z.ipv6().transform(normalizeIpv6Address)],
        { error: 'Expected an IP address such as 203.0.113.10' },
      )
      .refine((address) => !isLocalAddress(address), {
        error: 'Expected an address that AWS can reach, not a loopback or link-local one',
      })
      .optional(),
    // The emulator drops a value that is no ARN without a word
    certificateArn: z
      .string()
      .regex(/^arn:aws[\w-]*:acm:[^:]+:\d{12}:certificate\/.+$/, 'Expected an ACM certificate ARN')
      .optional(),
    deviceName: z.string().min(1).max(MAX_DEVICE_NAME_LENGTH).optional(),
  })
  .refine(({ ipAddress, certificateArn }) => ipAddress || certificateArn, {
    error: 'Expected an IP address or a certificate',
    path: ['ipAddress'],
  });
