import { type ResourceType, SetIpAddressTypeCommand } from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import type { IpAddressTypeInput } from './networking-schemas.js';

/** Turns IPv6 on (dualstack) or off (ipv4) for a resource that has an IPv4 address. */
export async function setIpAddressType(
  context: LightsailContext,
  resourceType: Extract<ResourceType, 'Distribution' | 'LoadBalancer'>,
  resourceName: string,
  { ipAddressType }: IpAddressTypeInput,
): Promise<void> {
  await context
    .lightsail()
    .send(new SetIpAddressTypeCommand({ resourceType, resourceName, ipAddressType }));
}
