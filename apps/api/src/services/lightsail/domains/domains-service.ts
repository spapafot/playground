import {
  CreateDomainCommand,
  CreateDomainEntryCommand,
  DeleteDomainCommand,
  DeleteDomainEntryCommand,
  type Domain,
  type DomainEntry,
  GetContainerServicesCommand,
  GetDistributionsCommand,
  GetDomainCommand,
  GetDomainsCommand,
  GetLoadBalancersCommand,
  UpdateDomainEntryCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';

const HTTP_BAD_REQUEST = 400;

/** The record types a Lightsail DNS zone holds (SOA is the zone's own and not offered). */
export const DOMAIN_ENTRY_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'SRV', 'TXT'] as const;
export type DomainEntryType = (typeof DOMAIN_ENTRY_TYPES)[number];

/** One DNS record of a zone; the name is the full domain name (www.example.com). */
export interface DomainEntrySummary {
  id: string;
  name: string;
  type: string;
  target: string;
  /** An A record that resolves to a load balancer or distribution by its DNS name. */
  isAlias: boolean;
}

/** A DNS zone with its records. The emulator creates it empty (no NS or SOA records). */
export interface DomainSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  entries: DomainEntrySummary[];
  tags: LightsailTag[];
}

export interface DomainEntryInput {
  name: string;
  type: DomainEntryType;
  target: string;
  isAlias: boolean;
}

/** A Lightsail resource that an alias record can resolve to. */
export interface AliasTarget {
  resourceType: 'LoadBalancer' | 'Distribution' | 'ContainerService';
  name: string;
  /** What the record resolves to. */
  dnsName: string;
}

/**
 * Shaped like the emulator's NotFoundException, so toApiError answers 404 for an entry id the
 * zone does not hold (DeleteDomainEntry itself would report success for any id).
 */
export class DomainEntryNotFoundError extends Error {
  readonly name = 'NotFoundException';
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(domainName: string, entry?: Pick<DomainEntrySummary, 'type' | 'name'>) {
    const record = entry ? `The DNS record ${entry.type} ${entry.name}` : 'This DNS record';
    super(`${record} does not exist in the DNS zone ${domainName}.`);
  }
}

export function toDomainEntrySummary(entry: DomainEntry): DomainEntrySummary {
  return {
    id: entry.id ?? '',
    name: entry.name ?? '',
    type: entry.type ?? '',
    target: entry.target ?? '',
    isAlias: entry.isAlias ?? false,
  };
}

export function toDomainSummary(domain: Domain): DomainSummary {
  return {
    name: domain.name ?? '',
    arn: domain.arn ?? null,
    createdAt: toIso(domain.createdAt),
    entries: (domain.domainEntries ?? []).map(toDomainEntrySummary),
    tags: toTags(domain.tags),
  };
}

function sameEntry(entry: DomainEntrySummary, input: DomainEntryInput): boolean {
  return (
    entry.name.toLowerCase() === input.name.toLowerCase() &&
    entry.type === input.type &&
    entry.target === input.target
  );
}

export async function listDomains(context: LightsailContext): Promise<DomainSummary[]> {
  const domains = await collectPages(async (pageToken) => {
    const output = await context.lightsail().send(new GetDomainsCommand({ pageToken }));
    return { items: output.domains, nextPageToken: output.nextPageToken };
  });
  return domains.map(toDomainSummary);
}

export async function getDomain(context: LightsailContext, name: string): Promise<DomainSummary> {
  const output = await context.lightsail().send(new GetDomainCommand({ domainName: name }));
  return toDomainSummary(output.domain ?? { name });
}

/** CreateDomain answers only its operation, so the zone is read back. */
export async function createDomain(
  context: LightsailContext,
  domainName: string,
  tags: readonly LightsailTagInput[],
): Promise<DomainSummary> {
  await context.lightsail().send(new CreateDomainCommand({ domainName, tags: toSdkTags(tags) }));
  return getDomain(context, domainName);
}

export async function deleteDomain(context: LightsailContext, name: string): Promise<void> {
  await context.lightsail().send(new DeleteDomainCommand({ domainName: name }));
}

/** CreateDomainEntry answers only its operation; the new record (with its id) is read back. */
export async function createDomainEntry(
  context: LightsailContext,
  domainName: string,
  input: DomainEntryInput,
): Promise<DomainEntrySummary> {
  await context.lightsail().send(
    new CreateDomainEntryCommand({
      domainName,
      domainEntry: {
        name: input.name,
        type: input.type,
        target: input.target,
        isAlias: input.isAlias,
      },
    }),
  );
  const domain = await getDomain(context, domainName);
  return (
    domain.entries.find((entry) => sameEntry(entry, input)) ?? {
      id: '',
      ...input,
    }
  );
}

/** `loaded` is the record as the user saw it, for the message when it is gone. */
async function findEntry(
  context: LightsailContext,
  domainName: string,
  entryId: string,
  loaded?: DomainEntrySummary,
): Promise<DomainEntrySummary> {
  const domain = await getDomain(context, domainName);
  const entry = domain.entries.find((candidate) => candidate.id === entryId);
  if (!entry) throw new DomainEntryNotFoundError(domainName, loaded);
  return entry;
}

/** The edited record, and the one that the form was opened with. */
interface DomainEntryEdit {
  entry: DomainEntryInput;
  loaded?: DomainEntrySummary;
}

/**
 * UpdateDomainEntry replaces the record with this id; it needs the whole record. An id the zone
 * does not hold answers NotFoundException, and a record that is no longer as `loaded` a 409.
 */
export async function updateDomainEntry(
  context: LightsailContext,
  domainName: string,
  entryId: string,
  { entry, loaded }: DomainEntryEdit,
): Promise<void> {
  if (loaded) {
    const current = await findEntry(context, domainName, entryId, loaded);
    assertLoadedState(`The DNS record ${current.name}`, loaded, current);
  }
  await context
    .lightsail()
    .send(new UpdateDomainEntryCommand({ domainName, domainEntry: { id: entryId, ...entry } }));
}

/**
 * DeleteDomainEntry takes the whole record (name, type and target), as AWS requires, so it is
 * read first; an id the zone does not hold is a 404.
 */
export async function deleteDomainEntry(
  context: LightsailContext,
  domainName: string,
  entryId: string,
): Promise<void> {
  const entry = await findEntry(context, domainName, entryId);
  await context.lightsail().send(new DeleteDomainEntryCommand({ domainName, domainEntry: entry }));
}

/** The load balancers, distributions and container services that an alias can point at. */
export async function listAliasTargets(context: LightsailContext): Promise<AliasTarget[]> {
  const [loadBalancers, distributions, { containerServices }] = await Promise.all([
    collectPages(async (pageToken) => {
      const output = await context.lightsail().send(new GetLoadBalancersCommand({ pageToken }));
      return { items: output.loadBalancers, nextPageToken: output.nextPageToken };
    }),
    collectPages(async (pageToken) => {
      const output = await context.lightsail().send(new GetDistributionsCommand({ pageToken }));
      return { items: output.distributions, nextPageToken: output.nextPageToken };
    }),
    context.lightsail().send(new GetContainerServicesCommand({})),
  ]);
  const targets: AliasTarget[] = [];
  for (const loadBalancer of loadBalancers) {
    if (loadBalancer.name && loadBalancer.dnsName) {
      targets.push({
        resourceType: 'LoadBalancer',
        name: loadBalancer.name,
        dnsName: loadBalancer.dnsName,
      });
    }
  }
  for (const distribution of distributions) {
    if (distribution.name && distribution.domainName) {
      targets.push({
        resourceType: 'Distribution',
        name: distribution.name,
        dnsName: distribution.domainName,
      });
    }
  }
  for (const { containerServiceName: name, url } of containerServices ?? []) {
    // The address is the URL without https:// and the last slash
    const address = url?.replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (name && address) {
      targets.push({ resourceType: 'ContainerService', name, dnsName: address });
    }
  }
  return targets;
}
