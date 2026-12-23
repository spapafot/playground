import {
  CreateDhcpOptionsCommand,
  DeleteDhcpOptionsCommand,
  DescribeDhcpOptionsCommand,
  type DhcpOptions,
  type EC2Client,
  type NewDhcpConfiguration,
  paginateDescribeDhcpOptions,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

const DOMAIN_NAME = 'domain-name';
const DOMAIN_NAME_SERVERS = 'domain-name-servers';
const NTP_SERVERS = 'ntp-servers';
const NETBIOS_NAME_SERVERS = 'netbios-name-servers';
const NETBIOS_NODE_TYPE = 'netbios-node-type';
const IPV6_LEASE_TIME = 'ipv6-address-preferred-lease-time';

export interface DhcpOptionSetSummary {
  dhcpOptionsId: string;
  name: string | null;
  ownerId: string | null;
  domainName: string | null;
  domainNameServers: string[];
  ntpServers: string[];
  netbiosNameServers: string[];
  netbiosNodeType: number | null;
  /** Seconds. */
  ipv6PreferredLeaseTime: number | null;
  tags: Ec2Tag[];
}

export interface CreateDhcpOptionSetInput {
  name?: string;
  domainName?: string;
  domainNameServers: string[];
  ntpServers: string[];
  netbiosNameServers: string[];
  netbiosNodeType?: number;
  ipv6PreferredLeaseTime?: number;
  tags: Ec2Tag[];
}

function toNumber(value: string | undefined): number | null {
  return value === undefined ? null : Number(value);
}

export function toDhcpOptionSetSummary(options: DhcpOptions): DhcpOptionSetSummary {
  const valuesOf = (key: string) =>
    (options.DhcpConfigurations?.find((entry) => entry.Key === key)?.Values ?? [])
      .map((value) => value.Value)
      .filter((value) => value !== undefined);
  return {
    dhcpOptionsId: options.DhcpOptionsId ?? '',
    name: nameFromTags(options.Tags),
    ownerId: options.OwnerId ?? null,
    domainName: valuesOf(DOMAIN_NAME).join(' ') || null,
    domainNameServers: valuesOf(DOMAIN_NAME_SERVERS),
    ntpServers: valuesOf(NTP_SERVERS),
    netbiosNameServers: valuesOf(NETBIOS_NAME_SERVERS),
    netbiosNodeType: toNumber(valuesOf(NETBIOS_NODE_TYPE)[0]),
    ipv6PreferredLeaseTime: toNumber(valuesOf(IPV6_LEASE_TIME)[0]),
    tags: toTags(options.Tags),
  };
}

export async function listDhcpOptionSets(client: EC2Client): Promise<DhcpOptionSetSummary[]> {
  const optionSets = await collect(
    paginateDescribeDhcpOptions({ client }, {}),
    (page) => page.DhcpOptions,
  );
  return optionSets.map(toDhcpOptionSetSummary);
}

export async function getDhcpOptionSet(
  client: EC2Client,
  dhcpOptionsId: string,
): Promise<DhcpOptionSetSummary> {
  const output = await client.send(
    new DescribeDhcpOptionsCommand({ DhcpOptionsIds: [dhcpOptionsId] }),
  );
  const options = output.DhcpOptions?.[0];
  if (!options) {
    throw notFoundError('InvalidDhcpOptionID.NotFound', 'DHCP option set', dhcpOptionsId);
  }
  return toDhcpOptionSetSummary(options);
}

/** Only the options that have a value; the emulator refuses an empty one. */
export function toDhcpConfigurations(input: CreateDhcpOptionSetInput): NewDhcpConfiguration[] {
  const options: Array<[key: string, values: string[]]> = [
    [DOMAIN_NAME, input.domainName ? [input.domainName] : []],
    [DOMAIN_NAME_SERVERS, input.domainNameServers],
    [NTP_SERVERS, input.ntpServers],
    [NETBIOS_NAME_SERVERS, input.netbiosNameServers],
    [NETBIOS_NODE_TYPE, input.netbiosNodeType ? [String(input.netbiosNodeType)] : []],
    [IPV6_LEASE_TIME, input.ipv6PreferredLeaseTime ? [String(input.ipv6PreferredLeaseTime)] : []],
  ];
  return options
    .filter(([, values]) => values.length > 0)
    .map(([key, values]) => ({ Key: key, Values: values }));
}

export async function createDhcpOptionSet(
  client: EC2Client,
  input: CreateDhcpOptionSetInput,
): Promise<DhcpOptionSetSummary> {
  const output = await client.send(
    new CreateDhcpOptionsCommand({
      DhcpConfigurations: toDhcpConfigurations(input),
      TagSpecifications: nameTagSpecifications('dhcp-options', input.name, input.tags),
    }),
  );
  if (!output.DhcpOptions) throw new Error('CreateDhcpOptions returned no option set.');
  return toDhcpOptionSetSummary(output.DhcpOptions);
}

export async function deleteDhcpOptionSet(client: EC2Client, dhcpOptionsId: string): Promise<void> {
  await getDhcpOptionSet(client, dhcpOptionsId);
  await client.send(new DeleteDhcpOptionsCommand({ DhcpOptionsId: dhcpOptionsId }));
}
