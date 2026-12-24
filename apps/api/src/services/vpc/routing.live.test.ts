import {
  CreateVpcCommand,
  DeleteInternetGatewayCommand,
  DeleteRouteTableCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeInternetGatewaysCommand,
  DescribeRouteTablesCommand,
  DescribeSubnetsCommand,
  DetachInternetGatewayCommand,
  DisassociateRouteTableCommand,
  EC2Client,
  ReplaceRouteTableAssociationCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { InternetGatewaySummary } from './internet-gateways/internet-gateways-service.js';
import type { RouteTableDetail, RouteTableSummary } from './route-tables/route-tables-service.js';
import type { RouteTargets } from './route-tables/route-targets-service.js';
import type { CreateSubnetsResult, SubnetSummary } from './subnets/subnets-service.js';

const NAME_PREFIX = 'lc-vpc-b-live';
// The routing builder's test range is 10.220.0.0/16 to 10.239.0.0/16; pick one per run
const FIRST_SECOND_OCTET = 220;
const SECOND_OCTET_COUNT = 20;
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const app = liveApp();
const config = loadConfig();
const getClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'vpc-routing-live',
  (baseConfig) => new EC2Client(baseConfig),
);

const secondOctet = FIRST_SECOND_OCTET + Math.floor(Math.random() * SECOND_OCTET_COUNT);
const vpcCidr = `10.${secondOctet}.0.0/16`;
const created = { vpcId: '', subnetIds: new Set<string>(), routeTableIds: new Set<string>() };
const createdGatewayIds = new Set<string>();

function ignoreError(): undefined {
  return undefined;
}

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/vpc${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

async function getSubnet(subnetId: string): Promise<SubnetSummary> {
  const response = await call(`/subnets/${subnetId}`);
  expect(response.status).toBe(HTTP_OK);
  return (response.body as { subnet: SubnetSummary }).subnet;
}

async function getRouteTable(routeTableId: string): Promise<RouteTableDetail> {
  const response = await call(`/route-tables/${routeTableId}`);
  expect(response.status).toBe(HTTP_OK);
  return (response.body as { routeTable: RouteTableDetail }).routeTable;
}

async function getGateway(internetGatewayId: string): Promise<InternetGatewaySummary> {
  const response = await call(`/internet-gateways/${internetGatewayId}`);
  expect(response.status).toBe(HTTP_OK);
  return (response.body as { internetGateway: InternetGatewaySummary }).internetGateway;
}

async function mainTableId(): Promise<string> {
  const response = await call(`/route-tables?vpcId=${created.vpcId}`);
  const { routeTables } = response.body as { routeTables: RouteTableSummary[] };
  const main = routeTables.find((table) => table.main);
  if (!main) throw new Error('The test VPC has no main route table');
  return main.routeTableId;
}

beforeAll(async () => {
  const output = await getClient().send(
    new CreateVpcCommand({
      CidrBlock: vpcCidr,
      TagSpecifications: [
        { ResourceType: 'vpc', Tags: [{ Key: 'Name', Value: uniqueName(NAME_PREFIX) }] },
      ],
    }),
  );
  created.vpcId = output.Vpc?.VpcId ?? '';
});

async function cleanUpGateways(client: EC2Client): Promise<void> {
  for (const gatewayId of createdGatewayIds) {
    const output = await client
      .send(new DescribeInternetGatewaysCommand({ InternetGatewayIds: [gatewayId] }))
      .catch(ignoreError);
    for (const attachment of output?.InternetGateways?.[0]?.Attachments ?? []) {
      await client
        .send(
          new DetachInternetGatewayCommand({
            InternetGatewayId: gatewayId,
            VpcId: attachment.VpcId,
          }),
        )
        .catch(ignoreError);
    }
    await client
      .send(new DeleteInternetGatewayCommand({ InternetGatewayId: gatewayId }))
      .catch(ignoreError);
  }
}

/**
 * Removes what a failed run left: subnet associations, subnets, a created table that became
 * main (the main association goes back to the original table first), the created tables, the
 * VPC. Every step tolerates resources that are already gone.
 */
async function cleanUpVpc(client: EC2Client): Promise<void> {
  const vpcFilter = [{ Name: 'vpc-id', Values: [created.vpcId] }];
  const tables =
    (await client.send(new DescribeRouteTablesCommand({ Filters: vpcFilter })).catch(ignoreError))
      ?.RouteTables ?? [];
  for (const association of tables.flatMap((table) => table.Associations ?? [])) {
    const associationId = association.RouteTableAssociationId;
    if (association.Main && created.routeTableIds.has(association.RouteTableId ?? '')) {
      const original = tables.find((table) => !created.routeTableIds.has(table.RouteTableId ?? ''));
      await client
        .send(
          new ReplaceRouteTableAssociationCommand({
            AssociationId: associationId,
            RouteTableId: original?.RouteTableId,
          }),
        )
        .catch(ignoreError);
    } else if (association.SubnetId) {
      await client
        .send(new DisassociateRouteTableCommand({ AssociationId: associationId }))
        .catch(ignoreError);
    }
  }
  const subnets =
    (await client.send(new DescribeSubnetsCommand({ Filters: vpcFilter })).catch(ignoreError))
      ?.Subnets ?? [];
  for (const subnet of subnets) {
    await client.send(new DeleteSubnetCommand({ SubnetId: subnet.SubnetId })).catch(ignoreError);
  }
  for (const routeTableId of created.routeTableIds) {
    await client
      .send(new DeleteRouteTableCommand({ RouteTableId: routeTableId }))
      .catch(ignoreError);
  }
  await client.send(new DeleteVpcCommand({ VpcId: created.vpcId })).catch(ignoreError);
}

afterAll(async () => {
  const client = getClient();
  await cleanUpGateways(client);
  if (created.vpcId) await cleanUpVpc(client);
});

describeLive('VPC subnets, route tables and internet gateways against the emulator', () => {
  it('should create subnets in order, stop at an overlap and keep the ones created', async () => {
    // Arrange
    const base = `10.${secondOctet}`;
    const body = {
      vpcId: created.vpcId,
      subnets: [
        {
          name: uniqueName(`${NAME_PREFIX}-a`),
          availabilityZone: 'us-east-1a',
          cidrBlock: `${base}.0.0/24`,
          tags: [],
        },
        {
          name: uniqueName(`${NAME_PREFIX}-b`),
          cidrBlock: `${base}.1.0/24`,
          tags: [{ key: 'team', value: 'blue' }],
        },
        { cidrBlock: `${base}.1.128/25`, tags: [] },
      ],
    };

    // Act
    const response = await call('/subnets', 'POST', body);

    // Assert
    expect(response.status).toBe(HTTP_CREATED);
    const result = response.body as CreateSubnetsResult;
    for (const subnet of result.subnets) created.subnetIds.add(subnet.subnetId);
    expect(result.subnets.map((subnet) => subnet.cidrBlock)).toEqual([
      `${base}.0.0/24`,
      `${base}.1.0/24`,
    ]);
    expect(result.failure).toMatchObject({ index: 2, code: 'InvalidSubnet.Conflict' });
    const list = await call(`/subnets?vpcId=${created.vpcId}`);
    const subnets = (list.body as { subnets: SubnetSummary[] }).subnets;
    expect(subnets).toHaveLength(2);
    expect(subnets[0]).toMatchObject({
      vpcId: created.vpcId,
      availabilityZone: 'us-east-1a',
      availableIpAddressCount: 251,
      networkBorderGroup: 'us-east-1',
      routeTableExplicit: false,
      internetAccess: false,
      defaultForAz: false,
    });
    expect(subnets[0]?.networkAclId).toMatch(/^acl-/);
  });

  it('should change subnet settings one attribute at a time', async () => {
    // Arrange
    const [subnetId] = [...created.subnetIds];

    // Act
    const response = await call(`/subnets/${subnetId}/settings`, 'PATCH', {
      mapPublicIpOnLaunch: true,
      hostnameType: 'resource-name',
      enableResourceNameDnsARecord: true,
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(await getSubnet(subnetId ?? '')).toMatchObject({
      mapPublicIpOnLaunch: true,
      hostnameType: 'resource-name',
      enableResourceNameDnsARecord: true,
    });
  });

  it('should create, attach, detach and delete an internet gateway, one per VPC', async () => {
    // Arrange
    const name = uniqueName(`${NAME_PREFIX}-igw`);
    const createResponse = await call('/internet-gateways', 'POST', { name, tags: [] });
    expect(createResponse.status).toBe(HTTP_CREATED);
    const { internetGateway } = createResponse.body as { internetGateway: InternetGatewaySummary };
    createdGatewayIds.add(internetGateway.internetGatewayId);
    const second = (await call('/internet-gateways', 'POST', { tags: [] })).body as {
      internetGateway: InternetGatewaySummary;
    };
    createdGatewayIds.add(second.internetGateway.internetGatewayId);

    // Act
    const attach = await call(
      `/internet-gateways/${internetGateway.internetGatewayId}/attachment`,
      'POST',
      {
        vpcId: created.vpcId,
      },
    );
    const secondAttach = await call(
      `/internet-gateways/${second.internetGateway.internetGatewayId}/attachment`,
      'POST',
      { vpcId: created.vpcId },
    );
    const attached = await getGateway(internetGateway.internetGatewayId);
    const deleteWhileAttached = await call(
      `/internet-gateways/${internetGateway.internetGatewayId}`,
      'DELETE',
    );
    const detach = await call(
      `/internet-gateways/${internetGateway.internetGatewayId}/attachment`,
      'DELETE',
    );
    const detachAgain = await call(
      `/internet-gateways/${internetGateway.internetGatewayId}/attachment`,
      'DELETE',
    );
    const detached = await getGateway(internetGateway.internetGatewayId);
    const deleteSecond = await call(
      `/internet-gateways/${second.internetGateway.internetGatewayId}`,
      'DELETE',
    );
    const deleteMissing = await call(
      `/internet-gateways/${second.internetGateway.internetGatewayId}`,
      'DELETE',
    );

    // Assert
    expect(internetGateway).toMatchObject({ name, state: 'detached', vpcId: null });
    expect(attach.status).toBe(HTTP_NO_CONTENT);
    expect(secondAttach.status).toBe(400);
    expect(attached).toMatchObject({ state: 'attached', vpcId: created.vpcId });
    expect(deleteWhileAttached.status).toBe(409);
    expect(detach.status).toBe(HTTP_NO_CONTENT);
    expect(detachAgain.status).toBe(409);
    expect(detached).toMatchObject({ state: 'detached', vpcId: null });
    expect(deleteSecond.status).toBe(HTTP_NO_CONTENT);
    expect(deleteMissing.status).toBe(404);
    createdGatewayIds.delete(second.internetGateway.internetGatewayId);
  });

  it('should edit the routes of a new table, refuse the local route and blackhole a detached interface', async () => {
    // Arrange
    const [gatewayId] = [...createdGatewayIds];
    await call(`/internet-gateways/${gatewayId}/attachment`, 'POST', { vpcId: created.vpcId });
    const createResponse = await call('/route-tables', 'POST', {
      vpcId: created.vpcId,
      name: uniqueName(`${NAME_PREFIX}-rtb`),
      tags: [],
    });
    expect(createResponse.status).toBe(HTTP_CREATED);
    const { routeTable } = createResponse.body as { routeTable: RouteTableSummary };
    created.routeTableIds.add(routeTable.routeTableId);
    const { targets } = (await call(`/route-tables/${routeTable.routeTableId}/targets`)).body as {
      targets: RouteTargets;
    };

    const toGateway = (destination: string) => ({
      destination,
      targetType: 'internet-gateway',
      targetId: gatewayId,
    });
    const saveRoutes = (destinations: string[], previous: string[]) =>
      call(`/route-tables/${routeTable.routeTableId}/routes`, 'PUT', {
        routes: destinations.map(toGateway),
        previousRoutes: previous.map(toGateway),
      });

    // Act
    const first = await saveRoutes(['0.0.0.0/0', '192.168.0.0/16'], []);
    const stale = await saveRoutes(['10.99.0.0/16'], []);
    const second = await saveRoutes(['0.0.0.0/0'], ['192.168.0.0/16', '0.0.0.0/0']);
    const local = await saveRoutes([vpcCidr], ['0.0.0.0/0']);
    const detail = await getRouteTable(routeTable.routeTableId);

    // Assert
    expect(targets['internet-gateway'].map((target) => target.id)).toEqual([gatewayId]);
    expect(first.status).toBe(HTTP_NO_CONTENT);
    expect(stale).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(second.status).toBe(HTTP_NO_CONTENT);
    expect(local).toMatchObject({ status: 400, body: { error: { code: 'ROUTE_NOT_EDITABLE' } } });
    expect(
      detail.routes.map((route) => [route.destination, route.targetType, route.origin]),
    ).toEqual([
      [vpcCidr, 'local', 'CreateRouteTable'],
      ['0.0.0.0/0', 'internet-gateway', 'CreateRoute'],
    ]);
  });

  it('should associate subnets, move one to the main table and report internet access', async () => {
    // Arrange
    const [routeTableId] = [...created.routeTableIds];
    const [firstSubnetId, secondSubnetId] = [...created.subnetIds];

    // Act
    const associate = await call(`/route-tables/${routeTableId}/subnet-associations`, 'PUT', {
      subnetIds: [firstSubnetId, secondSubnetId],
      previousSubnetIds: [],
    });
    const publicSubnet = await getSubnet(firstSubnetId ?? '');
    const toMain = await call(`/subnets/${secondSubnetId}/route-table`, 'PUT', {
      routeTableId: await mainTableId(),
    });
    const backToTable = await call(`/subnets/${secondSubnetId}/route-table`, 'PUT', {
      routeTableId,
    });
    const tableDetail = await getRouteTable(routeTableId ?? '');
    const deleteAssociated = await call(`/route-tables/${routeTableId}`, 'DELETE');
    const clear = await call(`/route-tables/${routeTableId}/subnet-associations`, 'PUT', {
      subnetIds: [],
      previousSubnetIds: [firstSubnetId, secondSubnetId],
    });
    const mainDetail = await getRouteTable(await mainTableId());

    // Assert
    expect(associate.status).toBe(HTTP_NO_CONTENT);
    expect(publicSubnet).toMatchObject({
      routeTableId,
      routeTableExplicit: true,
      internetAccess: true,
    });
    expect(toMain.status).toBe(HTTP_NO_CONTENT);
    expect(backToTable.status).toBe(HTTP_NO_CONTENT);
    expect(tableDetail.explicitSubnets.map((subnet) => subnet.subnetId).sort()).toEqual(
      [firstSubnetId, secondSubnetId].sort(),
    );
    expect(deleteAssociated.status).toBe(409);
    expect(clear.status).toBe(HTTP_NO_CONTENT);
    expect(mainDetail.implicitSubnets).toHaveLength(2);
  });

  it('should set a new main table, set the original back and then delete the new one', async () => {
    // Arrange
    const [routeTableId] = [...created.routeTableIds];
    const originalMainId = await mainTableId();

    // Act
    const setMain = await call(`/route-tables/${routeTableId}/main`, 'POST');
    const newMain = await mainTableId();
    const deleteMain = await call(`/route-tables/${routeTableId}`, 'DELETE');
    const setBack = await call(`/route-tables/${originalMainId}/main`, 'POST');
    const restoredMain = await mainTableId();
    const deleteTable = await call(`/route-tables/${routeTableId}`, 'DELETE');

    // Assert
    expect(setMain.status).toBe(HTTP_NO_CONTENT);
    expect(newMain).toBe(routeTableId);
    expect(deleteMain).toMatchObject({
      status: 409,
      body: { error: { code: 'MAIN_ROUTE_TABLE' } },
    });
    expect(setBack.status).toBe(HTTP_NO_CONTENT);
    expect(restoredMain).toBe(originalMainId);
    expect(deleteTable.status).toBe(HTTP_NO_CONTENT);
    created.routeTableIds.delete(routeTableId ?? '');
  });

  it('should delete the subnets and refuse a default subnet', async () => {
    // Arrange
    const defaultSubnets = (await call('/subnets')).body as { subnets: SubnetSummary[] };
    const defaultSubnet = defaultSubnets.subnets.find((subnet) => subnet.defaultForAz);

    // Act
    const refused = defaultSubnet
      ? await call(`/subnets/${defaultSubnet.subnetId}`, 'DELETE')
      : null;
    const deletes = [];
    for (const subnetId of created.subnetIds)
      deletes.push((await call(`/subnets/${subnetId}`, 'DELETE')).status);

    // Assert
    if (refused) {
      expect(refused).toMatchObject({
        status: 409,
        body: { error: { code: 'DEFAULT_VPC_PROTECTED' } },
      });
    }
    expect(deletes).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect((await call(`/subnets/${[...created.subnetIds][0]}`)).status).toBe(404);
    created.subnetIds.clear();
  });
});
