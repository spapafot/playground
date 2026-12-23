import { z } from 'zod';

const MAX_ASN = 4_294_967_294;
const MAX_DEVICE_NAME_LENGTH = 255;

/** The settings of a new customer gateway, also inside the form of a new VPN connection. */
export const customerGatewaySettingsSchema = z
  .object({
    bgpAsn: z.number().int().min(1).max(MAX_ASN),
    ipAddress: z
      .union([z.ipv4(), z.ipv6()], { error: 'Expected an IP address such as 203.0.113.10' })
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
