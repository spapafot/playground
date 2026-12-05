import {
  type EC2Client,
  type Filter,
  type RouteTable,
  paginateDescribeNetworkAcls,
  paginateDescribeRouteTables,
  type NetworkAcl,
} from '@aws-sdk/client-ec2';

/**
 * Reads several areas share: the subnets list and the resource map both need each subnet's
 * route table (explicit, or the VPC's main one) and network ACL.
 */

function vpcFilter(vpcId: string | undefined): Filter[] | undefined {
  return vpcId ? [{ Name: 'vpc-id', Values: [vpcId] }] : undefined;
}

export async function listRouteTables(client: EC2Client, vpcId?: string): Promise<RouteTable[]> {
  const tables: RouteTable[] = [];
  for await (const page of paginateDescribeRouteTables({ client }, { Filters: vpcFilter(vpcId) })) {
    tables.push(...(page.RouteTables ?? []));
  }
  return tables;
}

export async function listNetworkAcls(client: EC2Client, vpcId?: string): Promise<NetworkAcl[]> {
  const acls: NetworkAcl[] = [];
  for await (const page of paginateDescribeNetworkAcls({ client }, { Filters: vpcFilter(vpcId) })) {
    acls.push(...(page.NetworkAcls ?? []));
  }
  return acls;
}

/** The table whose association says Main for this VPC, if any. */
export function mainRouteTable(
  tables: readonly RouteTable[],
  vpcId: string,
): RouteTable | undefined {
  return tables.find(
    (table) =>
      table.VpcId === vpcId && (table.Associations ?? []).some((association) => association.Main),
  );
}

/** The route table that decides a subnet's traffic: its explicit association or the main one. */
export function routeTableForSubnet(
  tables: readonly RouteTable[],
  subnetId: string,
  vpcId: string,
): { table: RouteTable | undefined; explicit: boolean } {
  const explicitTable = tables.find((table) =>
    (table.Associations ?? []).some((association) => association.SubnetId === subnetId),
  );
  if (explicitTable) return { table: explicitTable, explicit: true };
  return { table: mainRouteTable(tables, vpcId), explicit: false };
}

/** A subnet is public when its route table sends some traffic to an internet gateway. */
export function routesToInternetGateway(table: RouteTable | undefined): boolean {
  return (table?.Routes ?? []).some((route) => route.GatewayId?.startsWith('igw-') ?? false);
}

export function networkAclForSubnet(
  acls: readonly NetworkAcl[],
  subnetId: string,
): NetworkAcl | undefined {
  return acls.find((acl) =>
    (acl.Associations ?? []).some((association) => association.SubnetId === subnetId),
  );
}
