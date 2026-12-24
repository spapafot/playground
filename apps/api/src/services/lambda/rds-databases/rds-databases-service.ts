import {
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  paginateDescribeSecurityGroups,
  type SecurityGroup,
} from '@aws-sdk/client-ec2';
import { UpdateFunctionConfigurationCommand, type VpcConfig } from '@aws-sdk/client-lambda';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { apiError, getConfiguration, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { grantVpcAccess } from '../role-permissions.js';
import {
  type Database,
  type DatabaseKind,
  getDatabaseNetwork,
  listDatabases,
  setDatabaseSecurityGroups,
} from './database-targets.js';

// The console's names for the pair of security groups a connection adds
const FUNCTION_GROUP_PREFIX = 'lambda-rds-';
const DATABASE_GROUP_PREFIX = 'rds-lambda-';
const LEFTOVER_TEXT = 'The database was not connected.';

/** True when the group accepts traffic from one of the function's groups. */
function acceptsFunction(group: SecurityGroup, functionGroupIds: Set<string>): boolean {
  return (group.IpPermissions ?? []).some((permission) =>
    (permission.UserIdGroupPairs ?? []).some(({ GroupId: id = '' }) => functionGroupIds.has(id)),
  );
}

async function listVpcSecurityGroups(
  context: LambdaContext,
  vpcId: string,
): Promise<SecurityGroup[]> {
  const groups: SecurityGroup[] = [];
  const pages = paginateDescribeSecurityGroups(
    { client: context.ec2() },
    { Filters: [{ Name: 'vpc-id', Values: [vpcId] }] },
  );
  for await (const page of pages) groups.push(...(page.SecurityGroups ?? []));
  return groups;
}

/** The databases whose security groups let the function in. */
export async function listConnectedDatabases(
  context: LambdaContext,
  functionName: string,
): Promise<Database[]> {
  const { VpcConfig: vpc } = await getConfiguration(context, functionName);
  const functionGroupIds = new Set(vpc?.SecurityGroupIds ?? []);
  if (functionGroupIds.size === 0) return [];
  const [databases, groups] = await Promise.all([
    listDatabases(context),
    // Read by VPC: an RDS default group may not exist in EC2, and asking for it by ID fails
    listVpcSecurityGroups(context, vpc?.VpcId ?? ''),
  ]);
  const openGroupIds = new Set(
    groups.filter((group) => acceptsFunction(group, functionGroupIds)).map(({ GroupId: id }) => id),
  );
  return databases.filter(({ securityGroupIds }) =>
    securityGroupIds.some((id) => openGroupIds.has(id)),
  );
}

async function createSecurityGroup(
  context: LambdaContext,
  name: string,
  description: string,
  vpcId: string,
): Promise<string> {
  const { GroupId: groupId = '' } = await context
    .ec2()
    .send(
      new CreateSecurityGroupCommand({ GroupName: name, Description: description, VpcId: vpcId }),
    );
  return groupId;
}

/** The first number both names are free with, as the console counts its connections. */
async function nextConnectionNumber(context: LambdaContext, vpcId: string): Promise<number> {
  const groups = await listVpcSecurityGroups(context, vpcId);
  const names = new Set(groups.map(({ GroupName: name }) => name));
  let number = 1;
  while (
    names.has(`${FUNCTION_GROUP_PREFIX}${number}`) ||
    names.has(`${DATABASE_GROUP_PREFIX}${number}`)
  ) {
    number += 1;
  }
  return number;
}

interface ConnectionGroups {
  functionGroupId: string;
  databaseGroupId: string;
}

async function deleteSecurityGroups(context: LambdaContext, groupIds: string[]): Promise<void> {
  for (const groupId of groupIds) {
    await context
      .ec2()
      .send(new DeleteSecurityGroupCommand({ GroupId: groupId }))
      // Best effort: the error that led here matters more
      .catch(() => undefined);
  }
}

async function createConnectionGroups(
  context: LambdaContext,
  functionName: string,
  database: Database,
  vpcId: string,
): Promise<ConnectionGroups> {
  const number = await nextConnectionNumber(context, vpcId);
  const created: string[] = [];
  try {
    const functionGroupId = await createSecurityGroup(
      context,
      `${FUNCTION_GROUP_PREFIX}${number}`,
      `Lets the function ${functionName} connect to ${database.identifier}`,
      vpcId,
    );
    created.push(functionGroupId);
    const databaseGroupId = await createSecurityGroup(
      context,
      `${DATABASE_GROUP_PREFIX}${number}`,
      `Lets ${database.identifier} accept connections from ${functionName}`,
      vpcId,
    );
    created.push(databaseGroupId);
    await context.ec2().send(
      new AuthorizeSecurityGroupIngressCommand({
        GroupId: databaseGroupId,
        IpPermissions: [
          {
            IpProtocol: 'tcp',
            FromPort: database.port ?? undefined,
            ToPort: database.port ?? undefined,
            UserIdGroupPairs: [{ GroupId: functionGroupId }],
          },
        ],
      }),
    );
    return { functionGroupId, databaseGroupId };
  } catch (error) {
    await deleteSecurityGroups(context, created.reverse());
    throw error;
  }
}

/** Lambda replaces the VPC settings as a whole. */
async function updateFunctionVpc(
  context: LambdaContext,
  functionName: string,
  vpcConfig: VpcConfig,
): Promise<void> {
  await context
    .lambda()
    .send(
      new UpdateFunctionConfigurationCommand({ FunctionName: functionName, VpcConfig: vpcConfig }),
    );
}

/**
 * The console's "Connect to RDS database": joins the function to the database's VPC, and adds a
 * pair of security groups that lets the function reach the database's port. When the database
 * refuses its group, the function gets its former VPC settings back.
 */
export async function connectDatabase(
  context: LambdaContext,
  functionName: string,
  kind: DatabaseKind,
  identifier: string,
): Promise<Database> {
  const { VpcConfig: functionVpc } = await waitUntilReady(context, functionName);
  const { database, vpcId, subnetIds } = await getDatabaseNetwork(context, kind, identifier);
  const isInVpc = Boolean(functionVpc?.SubnetIds?.length);
  if (isInVpc && functionVpc?.VpcId !== vpcId) {
    throw apiError(
      'InvalidParameterValueException',
      400,
      `The function is in ${functionVpc?.VpcId}, and the database is in ${vpcId}. They need the same VPC.`,
    );
  }
  await grantVpcAccess(context, functionName);
  return withReportedRollback(LEFTOVER_TEXT, async (onFailure) => {
    const groups = await createConnectionGroups(context, functionName, database, vpcId);
    onFailure(() =>
      deleteSecurityGroups(context, [groups.databaseGroupId, groups.functionGroupId]),
    );
    await updateFunctionVpc(context, functionName, {
      SubnetIds: isInVpc ? functionVpc?.SubnetIds : subnetIds,
      SecurityGroupIds: [...(functionVpc?.SecurityGroupIds ?? []), groups.functionGroupId],
      Ipv6AllowedForDualStack: functionVpc?.Ipv6AllowedForDualStack,
    });
    onFailure(async () => {
      await waitUntilReady(context, functionName);
      await updateFunctionVpc(context, functionName, {
        SubnetIds: functionVpc?.SubnetIds ?? [],
        SecurityGroupIds: functionVpc?.SecurityGroupIds ?? [],
        Ipv6AllowedForDualStack: functionVpc?.Ipv6AllowedForDualStack,
      });
      await waitUntilReady(context, functionName);
    }, `The function still has the security group ${groups.functionGroupId}.`);
    await setDatabaseSecurityGroups(context, database, [
      ...database.securityGroupIds,
      groups.databaseGroupId,
    ]);
    await waitUntilReady(context, functionName);
    return database;
  });
}
