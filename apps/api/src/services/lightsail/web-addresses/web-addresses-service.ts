import {
  CheckSubdomainAvailabilityCommand,
  CreateSubdomainCommand,
  DeleteSubdomainCommand,
  GetSubdomainsCommand,
  type Subdomain,
  type SubdomainAttachableResource,
  UpdateSubdomainAssociationCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LightsailContext } from '../lightsail-context.js';
import { toIso } from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';
import { getDistribution } from '../networking/distributions-service.js';

/** The API calls a web address a subdomain: "mysite" for mysite.amazonlightsail.com. */
const WEB_ADDRESS_DOMAIN = 'amazonlightsail.com';

export interface WebAddressResource {
  arn: string | null;
  name: string;
}

export interface WebAddressSummary {
  /** "mysite", or "blog.mysite" for a child web address. */
  name: string;
  /** mysite.amazonlightsail.com */
  webAddress: string;
  /** The name of the web address above a child one. */
  parentName: string | null;
  /**
   * CREATING, CREATE_FAILED, UNATTACHED, ATTACHING, ATTACHED, DETACHING, TRANSFERRING, or IMPLICIT
   * for the parent of a child web address that was not created itself.
   */
  state: string;
  createdAt: string | null;
  attachedResource: WebAddressResource | null;
  /** The distribution that it is being attached or transferred to. */
  attachingResource: WebAddressResource | null;
}

export interface WebAddressAvailability {
  name: string;
  isAvailable: boolean;
}

export function toWebAddress(name: string): string {
  return `${name}.${WEB_ADDRESS_DOMAIN}`;
}

function parentNameOf(name: string): string | null {
  const separator = name.indexOf('.');
  return separator === -1 ? null : name.slice(separator + 1);
}

function toResource(resource: SubdomainAttachableResource | undefined): WebAddressResource | null {
  if (!resource) return null;
  return { arn: resource.arn ?? null, name: resource.name ?? '' };
}

export function toWebAddressSummary(subdomain: Subdomain): WebAddressSummary {
  const name = subdomain.subdomainName ?? '';
  return {
    name,
    webAddress: subdomain.fqdn ?? toWebAddress(name),
    parentName: parentNameOf(name),
    state: subdomain.state ?? 'UNKNOWN',
    createdAt: toIso(subdomain.createdAt),
    attachedResource: toResource(subdomain.attachedResource),
    attachingResource: toResource(subdomain.attachingResource),
  };
}

/** Every web address, each one followed by its children (GetSubdomains nests them). */
export async function listWebAddresses(context: LightsailContext): Promise<WebAddressSummary[]> {
  const subdomains = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetSubdomainsCommand({ pageToken }));
    return { items: output.subdomains, nextPageToken: output.nextPageToken };
  });
  return subdomains
    .flatMap((subdomain) => [subdomain, ...(subdomain.children ?? [])])
    .map(toWebAddressSummary);
}

/** A name that the account doesn't hold answers NotFoundException. */
async function getWebAddress(context: LightsailContext, name: string): Promise<WebAddressSummary> {
  const output = await context.lightsail().send(new GetSubdomainsCommand({ subdomainName: name }));
  return toWebAddressSummary(output.subdomains?.[0] ?? { subdomainName: name });
}

/** Without a reservation, so the name is still free for others after the check. */
export async function checkWebAddress(
  context: LightsailContext,
  name: string,
): Promise<WebAddressAvailability> {
  const output = await context
    .lightsail()
    .send(new CheckSubdomainAvailabilityCommand({ subdomainName: name }));
  return { name, isAvailable: output.available ?? false };
}

export interface CreateWebAddressInput {
  name: string;
  /** Refuses a child whose parent is gone, which Lightsail would hold again as IMPLICIT. */
  needsParent: boolean;
}

/** Also claims an IMPLICIT parent, which has the same call. */
export async function createWebAddress(
  context: LightsailContext,
  { name, needsParent }: CreateWebAddressInput,
): Promise<WebAddressSummary> {
  const parentName = parentNameOf(name);
  if (needsParent && parentName) await getWebAddress(context, parentName);
  const output = await context
    .lightsail()
    .send(new CreateSubdomainCommand({ subdomainName: name }));
  return toWebAddressSummary(output.subdomain ?? { subdomainName: name });
}

/** Refused unless it is unattached. One with children becomes IMPLICIT instead of going away. */
export async function deleteWebAddress(context: LightsailContext, name: string): Promise<void> {
  await context.lightsail().send(new DeleteSubdomainCommand({ subdomainName: name }));
}

export async function attachWebAddress(
  context: LightsailContext,
  name: string,
  distributionName: string,
): Promise<void> {
  const { arn } = await getDistribution(context, distributionName);
  await context.lightsail().send(
    new UpdateSubdomainAssociationCommand({
      subdomainName: name,
      action: 'ASSOCIATE',
      targetResourceArn: arn ?? undefined,
    }),
  );
}

/** The resource that the page showed as attached; null for none. */
interface LoadedAttachment {
  resourceArn: string | null;
}

/** Refuses to take the web address away from another resource than the one that the page named. */
async function assertLoadedAttachment(
  context: LightsailContext,
  name: string,
  loaded: LoadedAttachment | undefined,
): Promise<void> {
  if (!loaded) return;
  const { attachedResource, webAddress } = await getWebAddress(context, name);
  assertLoadedState(
    `The attachment of ${webAddress}`,
    loaded.resourceArn,
    attachedResource?.arn ?? null,
  );
}

export interface TransferWebAddressInput {
  distributionName: string;
  loaded?: LoadedAttachment;
}

/** Possible once in 24 hours for each web address. */
export async function transferWebAddress(
  context: LightsailContext,
  name: string,
  { distributionName, loaded }: TransferWebAddressInput,
): Promise<void> {
  const { arn } = await getDistribution(context, distributionName);
  await assertLoadedAttachment(context, name, loaded);
  await context.lightsail().send(
    new UpdateSubdomainAssociationCommand({
      subdomainName: name,
      action: 'TRANSFER',
      targetResourceArn: arn ?? undefined,
    }),
  );
}

export async function detachWebAddress(
  context: LightsailContext,
  name: string,
  loaded?: LoadedAttachment,
): Promise<void> {
  await assertLoadedAttachment(context, name, loaded);
  await context
    .lightsail()
    .send(new UpdateSubdomainAssociationCommand({ subdomainName: name, action: 'DISASSOCIATE' }));
}
