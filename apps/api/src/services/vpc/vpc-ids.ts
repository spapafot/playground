import { z } from 'zod';

function idSchema(prefix: string, example: string) {
  return z.string().regex(new RegExp(`^${prefix}-[0-9a-f]+$`), `Expected an ID such as ${example}`);
}

/** The resource IDs the VPC routes take in paths, query strings and bodies. */
export const vpcIdSchema = idSchema('vpc', 'vpc-0123abcd');
export const subnetIdSchema = idSchema('subnet', 'subnet-0123abcd');
export const routeTableIdSchema = idSchema('rtb', 'rtb-0123abcd');
export const internetGatewayIdSchema = idSchema('igw', 'igw-0123abcd');
export const egressOnlyGatewayIdSchema = idSchema('eigw', 'eigw-0123abcd');
export const peeringConnectionIdSchema = idSchema('pcx', 'pcx-0123abcd');
export const dhcpOptionsIdSchema = idSchema('dopt', 'dopt-0123abcd');
export const prefixListIdSchema = idSchema('pl', 'pl-0123abcd');
export const customerGatewayIdSchema = idSchema('cgw', 'cgw-0123abcd');
export const virtualPrivateGatewayIdSchema = idSchema('vgw', 'vgw-0123abcd');
export const vpnConnectionIdSchema = idSchema('vpn', 'vpn-0123abcd');
export const clientVpnEndpointIdSchema = idSchema('cvpn-endpoint', 'cvpn-endpoint-0123abcd');
export const clientVpnAssociationIdSchema = idSchema('cvpn-assoc', 'cvpn-assoc-0123abcd');
export const transitGatewayIdSchema = idSchema('tgw', 'tgw-0123abcd');
export const transitGatewayAttachmentIdSchema = idSchema('tgw-attach', 'tgw-attach-0123abcd');
export const transitGatewayRouteTableIdSchema = idSchema('tgw-rtb', 'tgw-rtb-0123abcd');
export const routeServerIdSchema = idSchema('rs', 'rs-0123abcd');
export const routeServerEndpointIdSchema = idSchema('rse', 'rse-0123abcd');
export const routeServerPeerIdSchema = idSchema('rsp', 'rsp-0123abcd');
export const trafficMirrorTargetIdSchema = idSchema('tmt', 'tmt-0123abcd');
export const trafficMirrorFilterIdSchema = idSchema('tmf', 'tmf-0123abcd');
export const trafficMirrorFilterRuleIdSchema = idSchema('tmfr', 'tmfr-0123abcd');
export const trafficMirrorSessionIdSchema = idSchema('tms', 'tms-0123abcd');
export const networkAclIdSchema = idSchema('acl', 'acl-0123abcd');
export const natGatewayIdSchema = idSchema('nat', 'nat-0123abcd');
export const allocationIdSchema = idSchema('eipalloc', 'eipalloc-0123abcd');
export const addressAssociationIdSchema = idSchema('eipassoc', 'eipassoc-0123abcd');
export const vpcCidrAssociationIdSchema = idSchema('vpc-cidr-assoc', 'vpc-cidr-assoc-0123abcd');
export const subnetCidrAssociationIdSchema = idSchema(
  'subnet-cidr-assoc',
  'subnet-cidr-assoc-0123abcd',
);
export const cidrReservationIdSchema = idSchema('scr', 'scr-0123abcd');
export const vpcEndpointIdSchema = idSchema('vpce', 'vpce-0123abcd');
export const endpointServiceIdSchema = idSchema('vpce-svc', 'vpce-svc-0123abcd');
export const instanceConnectEndpointIdSchema = idSchema('eice', 'eice-0123abcd');
export const securityGroupIdSchema = idSchema('sg', 'sg-0123abcd');
export const encryptionControlIdSchema = idSchema('vec', 'vec-0123abcd');
export const flowLogIdSchema = idSchema('fl', 'fl-0123abcd');
export const networkInterfaceIdSchema = idSchema('eni', 'eni-0123abcd');
export const instanceIdSchema = idSchema('i', 'i-0123abcd');

/** The ID of any resource: a type prefix such as "vpc" or "tgw-attach" and a hexadecimal suffix. */
export const taggedResourceIdSchema = z
  .string()
  .regex(/^[a-z]+(?:-[a-z]+)*-[0-9a-f]+$/, 'Expected a resource ID such as vpc-0123abcd');

/** Tags as the forms send them; the Name tag travels separately as `name`. */
export const tagsSchema = z
  .array(z.object({ key: z.string().min(1).max(128), value: z.string().max(256) }))
  .max(50);

// A tag value holds up to 256 characters, and the Name is one
const MAX_NAME_LENGTH = 256;

/** The name field of a create form, sent apart from the other tags. */
export const nameSchema = z.string().trim().max(MAX_NAME_LENGTH);

export const ipv4AddressSchema = z.ipv4({ error: 'Expected an IPv4 address such as 10.0.0.10' });

export const ipAddressSchema = z.union([z.ipv4(), z.ipv6()], { error: 'Expected an IP address' });

/** An IPv4 CIDR block such as 10.0.0.0/16; the emulator checks the size and range. */
export const ipv4CidrSchema = z
  .string()
  .regex(
    /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}\/(\d|[12]\d|3[0-2])$/,
    'Expected an IPv4 CIDR block such as 10.0.0.0/16',
  );

/** An IPv6 CIDR block such as 2001:db8::/64; the emulator checks the size and range. */
export const ipv6CidrSchema = z.cidrv6({ error: 'Expected an IPv6 CIDR block such as ::/0' });

/** The only size a subnet's IPv6 block can have in the emulator. */
export const subnetIpv6CidrSchema = ipv6CidrSchema.refine(
  (cidr) => cidr.endsWith('/64'),
  'Expected an IPv6 CIDR block with the size /64',
);
