import {
  AllocateStaticIpCommand,
  AttachStaticIpCommand,
  DetachStaticIpCommand,
  GetStaticIpCommand,
  GetStaticIpsCommand,
  ReleaseStaticIpCommand,
  type StaticIp,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import { type LightsailLocation, toIso, toLocation } from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';
import { LightsailRequestError } from './lightsail-request-error.js';

/** A static IP; Region-wide (zone "all") until it is attached. Static IPs take no tags. */
export interface StaticIpSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  location: LightsailLocation;
  ipAddress: string | null;
  isAttached: boolean;
  /** The instance name. */
  attachedTo: string | null;
}

export function toStaticIpSummary(staticIp: StaticIp, region: string): StaticIpSummary {
  return {
    name: staticIp.name ?? '',
    arn: staticIp.arn ?? null,
    createdAt: toIso(staticIp.createdAt),
    location: toLocation(staticIp.location, region),
    ipAddress: staticIp.ipAddress ?? null,
    isAttached: staticIp.isAttached ?? false,
    attachedTo: staticIp.attachedTo ?? null,
  };
}

export async function listStaticIps(context: LightsailContext): Promise<StaticIpSummary[]> {
  const staticIps = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetStaticIpsCommand({ pageToken }));
    return { items: output.staticIps, nextPageToken: output.nextPageToken };
  });
  return staticIps.map((staticIp) => toStaticIpSummary(staticIp, context.region));
}

export async function getStaticIp(
  context: LightsailContext,
  staticIpName: string,
): Promise<StaticIpSummary> {
  const output = await context.lightsail().send(new GetStaticIpCommand({ staticIpName }));
  return toStaticIpSummary(output.staticIp ?? {}, context.region);
}

export async function allocateStaticIp(
  context: LightsailContext,
  staticIpName: string,
): Promise<StaticIpSummary> {
  await context.lightsail().send(new AllocateStaticIpCommand({ staticIpName }));
  return getStaticIp(context, staticIpName);
}

/** The instance's public IP becomes the static IP. An attached IP cannot move (409). */
export async function attachStaticIp(
  context: LightsailContext,
  staticIpName: string,
  instanceName: string,
): Promise<void> {
  await context.lightsail().send(new AttachStaticIpCommand({ staticIpName, instanceName }));
}

/** The instance gets a new public IP. */
export async function detachStaticIp(
  context: LightsailContext,
  staticIpName: string,
): Promise<void> {
  await context.lightsail().send(new DetachStaticIpCommand({ staticIpName }));
}

/**
 * Releases a detached static IP. The emulator would silently detach an attached one; AWS
 * refuses, and so does Playground (409), so an instance never loses its address by surprise.
 */
export async function releaseStaticIp(
  context: LightsailContext,
  staticIpName: string,
): Promise<void> {
  const staticIp = await getStaticIp(context, staticIpName);
  if (staticIp.isAttached) {
    throw new LightsailRequestError(
      'OperationFailureException',
      `The static IP ${staticIpName} is attached to ${staticIp.attachedTo ?? 'an instance'}. Detach it before you delete it.`,
    );
  }
  await context.lightsail().send(new ReleaseStaticIpCommand({ staticIpName }));
}
