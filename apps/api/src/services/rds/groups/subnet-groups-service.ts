import {
  CreateDBSubnetGroupCommand,
  type DBSubnetGroup,
  DeleteDBSubnetGroupCommand,
  DescribeDBSubnetGroupsCommand,
  ModifyDBSubnetGroupCommand,
  paginateDescribeDBSubnetGroups,
} from '@aws-sdk/client-rds';
import { mergeEdit } from '../../shared/merge-edit.js';
import type { RdsContext } from '../rds-context.js';
import type { SubnetDto } from '../shared/rds-dtos.js';
import { GROUPS_MAX_RECORDS, notFound } from './groups-common.js';

/** The subnet group every account starts with; see listSubnetGroups. */
export const DEFAULT_SUBNET_GROUP_NAME = 'default';

export interface SubnetGroupDto {
  name: string;
  arn: string;
  description: string;
  /** "Complete" for every group the emulator answers. */
  status: string | null;
  vpcId: string | null;
  subnets: SubnetDto[];
  supportedNetworkTypes: string[];
}

export interface SubnetGroupInput {
  name: string;
  description: string;
  subnetIds: string[];
}

export function toSubnetGroupDto(group: DBSubnetGroup): SubnetGroupDto {
  return {
    name: group.DBSubnetGroupName ?? '',
    arn: group.DBSubnetGroupArn ?? '',
    description: group.DBSubnetGroupDescription ?? '',
    status: group.SubnetGroupStatus ?? null,
    vpcId: group.VpcId ?? null,
    subnets: (group.Subnets ?? []).map((subnet) => ({
      id: subnet.SubnetIdentifier ?? '',
      availabilityZone: subnet.SubnetAvailabilityZone?.Name ?? null,
      status: subnet.SubnetStatus ?? null,
    })),
    supportedNetworkTypes: group.SupportedNetworkTypes ?? [],
  };
}

/**
 * Every DB subnet group. The emulator has answered the seeded `default` group without a name
 * with a random VPC id and no subnets, and correctly by name, so that one is read by name.
 */
export async function listSubnetGroups(context: RdsContext): Promise<SubnetGroupDto[]> {
  const groups: SubnetGroupDto[] = [];
  const pages = paginateDescribeDBSubnetGroups(
    { client: context.rds() },
    { MaxRecords: GROUPS_MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const group of page.DBSubnetGroups ?? []) groups.push(toSubnetGroupDto(group));
  }
  const defaultIndex = groups.findIndex((group) => group.name === DEFAULT_SUBNET_GROUP_NAME);
  if (defaultIndex >= 0) {
    groups[defaultIndex] = await getSubnetGroup(context, DEFAULT_SUBNET_GROUP_NAME);
  }
  return groups;
}

/** Throws DBSubnetGroupNotFoundFault (404) for a missing group. */
export async function getSubnetGroup(context: RdsContext, name: string): Promise<SubnetGroupDto> {
  const result = await context
    .rds()
    .send(new DescribeDBSubnetGroupsCommand({ DBSubnetGroupName: name }));
  const group = result.DBSubnetGroups?.[0];
  if (!group) {
    throw notFound('DBSubnetGroupNotFoundFault', `DB Subnet group '${name}' not found.`);
  }
  return toSubnetGroupDto(group);
}

export async function createSubnetGroup(
  context: RdsContext,
  input: SubnetGroupInput,
): Promise<SubnetGroupDto> {
  const result = await context.rds().send(
    new CreateDBSubnetGroupCommand({
      DBSubnetGroupName: input.name,
      DBSubnetGroupDescription: input.description,
      SubnetIds: input.subnetIds,
    }),
  );
  return toSubnetGroupDto(result.DBSubnetGroup ?? {});
}

async function mergeSubnetGroupEdit(
  context: RdsContext,
  name: string,
  edited: Omit<SubnetGroupInput, 'name'>,
  loaded: Omit<SubnetGroupInput, 'name'>,
): Promise<Omit<SubnetGroupInput, 'name'>> {
  const { description, subnets } = await getSubnetGroup(context, name);
  const current = { description, subnetIds: subnets.map((subnet) => subnet.id) };
  return mergeEdit(
    'The subnet group',
    { current, edited, loaded },
    { lists: { subnetIds: { fewest: 1 } } },
  );
}

export interface ModifySubnetGroupInput extends SubnetGroupInput {
  /** What the form was opened with: only the difference is saved. */
  loaded?: Omit<SubnetGroupInput, 'name'>;
}

/**
 * RDS replaces the description and the whole subnet list, so the user's change goes on top of the
 * current ones; the name and VPC cannot change.
 */
export async function modifySubnetGroup(
  context: RdsContext,
  { name, loaded, ...edited }: ModifySubnetGroupInput,
): Promise<SubnetGroupDto> {
  const settings = loaded ? await mergeSubnetGroupEdit(context, name, edited, loaded) : edited;
  const result = await context.rds().send(
    new ModifyDBSubnetGroupCommand({
      DBSubnetGroupName: name,
      DBSubnetGroupDescription: settings.description,
      SubnetIds: settings.subnetIds,
    }),
  );
  return toSubnetGroupDto(result.DBSubnetGroup ?? {});
}

/** A group in use answers InvalidDBSubnetGroupStateFault (409). */
export async function deleteSubnetGroup(context: RdsContext, name: string): Promise<void> {
  await context.rds().send(new DeleteDBSubnetGroupCommand({ DBSubnetGroupName: name }));
}
