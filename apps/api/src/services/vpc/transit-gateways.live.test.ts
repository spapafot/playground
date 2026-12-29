import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { FlowLogSummary } from './flow-logs/flow-logs-service.js';
import type { TransitGatewayAttachmentDetail } from './transit-gateway-attachments/attachments-service.js';
import type {
  TransitGatewayRouteTableDetail,
  TransitGatewayRouteTableSummary,
} from './transit-gateway-route-tables/route-tables-service.js';
import type { TransitGatewaySummary } from './transit-gateways/transit-gateways-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';
import { waitUntil } from './vpcs/wait.js';

const OPTIONS = {
  dnsSupport: true,
  vpnEcmpSupport: true,
  securityGroupReferencing: false,
  defaultRouteTableAssociation: true,
  defaultRouteTablePropagation: true,
  cidrBlocks: ['10.99.0.0/24'],
};
const ATTACHMENT_SETTINGS = {
  dnsSupport: true,
  securityGroupReferencing: false,
  ipv6Support: false,
  applianceModeSupport: false,
};

describeLive('transit gateways (live)', () => {
  const live = createLiveVpcContext('tgw');

  const readGateway = async (id: string) =>
    (await live.send<{ transitGateway: TransitGatewaySummary }>(`vpc/transit-gateways/${id}`)).body
      .transitGateway;
  const readAttachment = async (id: string) =>
    (
      await live.send<{ transitGatewayAttachment: TransitGatewayAttachmentDetail }>(
        `vpc/transit-gateway-attachments/${id}`,
      )
    ).body.transitGatewayAttachment;
  const readTable = async (id: string) =>
    (
      await live.send<{ transitGatewayRouteTable: TransitGatewayRouteTableDetail }>(
        `vpc/transit-gateway-route-tables/${id}`,
      )
    ).body.transitGatewayRouteTable;

  async function createGateway(options: Record<string, unknown> = {}): Promise<string> {
    const created = await live.send<{ transitGateway: TransitGatewaySummary }>(
      'vpc/transit-gateways',
      'POST',
      { ...OPTIONS, name: live.name(), ...options },
    );
    expect(created.status).toBe(201);
    const { transitGatewayId } = created.body.transitGateway;
    live.onCleanup(() => live.send(`vpc/transit-gateways/${transitGatewayId}`, 'DELETE'));
    await waitUntil(
      async () => (await readGateway(transitGatewayId)).state === 'available',
      'the transit gateway',
    );
    return transitGatewayId;
  }

  async function createAttachment(
    transitGatewayId: string,
    vpcId: string,
    subnetIds: string[],
  ): Promise<string> {
    const created = await live.send<{ transitGatewayAttachment: TransitGatewayAttachmentDetail }>(
      'vpc/transit-gateway-attachments',
      'POST',
      { ...ATTACHMENT_SETTINGS, name: live.name(), transitGatewayId, vpcId, subnetIds },
    );
    expect(created.status).toBe(201);
    const { attachmentId } = created.body.transitGatewayAttachment;
    // The gateway cannot be deleted before its attachments are gone
    live.onCleanup(async () => {
      await live.send(`vpc/transit-gateway-attachments/${attachmentId}`, 'DELETE');
      await waitUntil(
        async () => (await readAttachment(attachmentId)).state === 'deleted',
        'the attachment to be deleted',
      );
    });
    await waitUntil(
      async () => (await readAttachment(attachmentId)).state === 'available',
      'the attachment',
    );
    return attachmentId;
  }

  it('should change the options of a transit gateway', async () => {
    const id = await createGateway({ defaultRouteTableAssociation: false });
    const created = await readGateway(id);
    expect(created).toMatchObject({
      defaultRouteTableAssociation: false,
      associationDefaultRouteTableId: null,
      cidrBlocks: ['10.99.0.0/24'],
    });

    const updated = await live.send(`vpc/transit-gateways/${id}`, 'PATCH', {
      ...OPTIONS,
      description: 'changed',
      amazonSideAsn: 64555,
      dnsSupport: false,
      cidrBlocks: { add: ['10.98.0.0/24'], remove: ['10.99.0.0/24'] },
      encryptionSupport: true,
      associationDefaultRouteTableId: created.propagationDefaultRouteTableId,
    });

    expect(updated.status).toBe(204);
    const changed = await readGateway(id);
    expect(changed).toMatchObject({
      description: 'changed',
      amazonSideAsn: 64555,
      dnsSupport: false,
      cidrBlocks: ['10.98.0.0/24'],
      associationDefaultRouteTableId: created.propagationDefaultRouteTableId,
    });
    expect(changed.encryptionState).toMatch(/^enabl/);
    expect((await live.send('vpc/transit-gateways/tgw-0123abcd')).status).toBe(404);
  });

  it('should create a flow log for a transit gateway that writes log files', async () => {
    const id = await createGateway();
    const bucket = live.name();
    await live.send('s3/buckets', 'POST', { name: bucket });
    live.onCleanup(async () => {
      await live.send(`s3/buckets/${bucket}/empty`, 'POST');
      await live.send(`s3/buckets/${bucket}`, 'DELETE');
    });

    const created = await live.send<{ flowLogIds: string[] }>('vpc/flow-logs', 'POST', {
      resourceIds: [id],
      maxAggregationInterval: 60,
      destination: {
        type: 's3',
        bucketArn: `arn:aws:s3:::${bucket}/tgw/`,
        hiveCompatiblePartitions: false,
        perHourPartition: false,
      },
      logFormat: '${resource-type} ${tgw-id} ${log-status}',
    });

    expect(created.status).toBe(201);
    const flowLogId = created.body.flowLogIds[0] ?? '';
    live.onCleanup(() => live.send(`vpc/flow-logs/${flowLogId}`, 'DELETE'));
    const { body } = await live.send<{ flowLogs: FlowLogSummary[] }>(
      `vpc/flow-logs?resourceId=${id}`,
    );
    expect(body.flowLogs).toMatchObject([
      { flowLogId, resourceId: id, trafficType: null, maxAggregationInterval: 60 },
    ]);
    const day = new Date().toISOString().slice(0, 10).replaceAll('-', '/');
    const prefix = `tgw/AWSLogs/000000000000/vpcflowlogs/us-east-1/${day}/`;
    await waitUntil(async () => {
      const { body: listing } = await live.send<{ objects: unknown[] }>(
        `s3/buckets/${bucket}/objects?prefix=${encodeURIComponent(prefix)}`,
      );
      return listing.objects.length > 0;
    }, 'a log file');
    expect((await live.send(`vpc/flow-logs/${flowLogId}`, 'DELETE')).status).toBe(204);
  });

  it('should attach a VPC and move the attachment to another subnet of the zone', async () => {
    const vpcId = await live.createVpc('10.215.0.0/16');
    const first = await live.createSubnet(vpcId, '10.215.1.0/24', 'us-east-1a');
    const second = await live.createSubnet(vpcId, '10.215.2.0/24', 'us-east-1a');
    const third = await live.createSubnet(vpcId, '10.215.3.0/24', 'us-east-1b');
    const id = await createGateway();
    const attachmentId = await createAttachment(id, vpcId, [first]);
    const attachmentPath = `vpc/transit-gateway-attachments/${attachmentId}`;

    const updated = await live.send(attachmentPath, 'PATCH', {
      ...ATTACHMENT_SETTINGS,
      applianceModeSupport: true,
      subnetIds: { add: [second, third], remove: [first] },
    });

    expect(updated).toMatchObject({ status: 204 });
    const { vpcSettings } = await readAttachment(attachmentId);
    expect(vpcSettings?.applianceModeSupport).toBe(true);
    expect(vpcSettings?.subnetIds.toSorted()).toEqual([second, third].toSorted());
    const inUse = await live.send(`vpc/transit-gateways/${id}`, 'DELETE');
    expect(inUse.status).toBeGreaterThanOrEqual(400);
    const usedSubnet = await live.send(`vpc/subnets/${second}`, 'DELETE');
    const freeSubnet = await live.send(`vpc/subnets/${first}`, 'DELETE');
    expect(usedSubnet).toMatchObject({
      status: 409,
      body: { error: { message: expect.stringContaining(attachmentId) } },
    });
    expect(freeSubnet.status).toBe(204);
  });

  it('should run a route table with its associations, propagations and routes', async () => {
    const vpcId = await live.createVpc('10.216.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.216.1.0/24', 'us-east-1a');
    const id = await createGateway({ defaultRouteTableAssociation: false });
    const attachmentId = await createAttachment(id, vpcId, [subnetId]);
    const created = await live.send<{ transitGatewayRouteTable: TransitGatewayRouteTableSummary }>(
      'vpc/transit-gateway-route-tables',
      'POST',
      { name: live.name(), transitGatewayId: id },
    );
    const { routeTableId } = created.body.transitGatewayRouteTable;
    const tablePath = `vpc/transit-gateway-route-tables/${routeTableId}`;
    await waitUntil(
      async () => (await readTable(routeTableId)).state === 'available',
      'the route table',
    );

    const statuses = [
      (await live.send(`${tablePath}/associations/${attachmentId}`, 'PUT')).status,
      (await live.send(`${tablePath}/propagations/${attachmentId}`, 'PUT')).status,
      (
        await live.send(`${tablePath}/routes`, 'POST', {
          destination: '10.50.0.0/16',
          target: attachmentId,
        })
      ).status,
      (await live.send(`${tablePath}/routes`, 'PUT', { destination: '10.50.0.0/16', target: null }))
        .status,
      (
        await live.send(`${tablePath}/routes`, 'POST', {
          destination: '10.51.0.0/16',
          target: null,
        })
      ).status,
    ];
    expect(statuses).toEqual([204, 204, 204, 204, 204]);
    await waitUntil(async () => {
      const { associations, propagations, routes } = await readTable(routeTableId);
      return (
        associations[0]?.state === 'associated' &&
        propagations[0]?.state === 'enabled' &&
        routes.length === 3
      );
    }, 'the entries of the route table');
    const { routes } = await readTable(routeTableId);
    expect(routes).toContainEqual({
      destination: '10.50.0.0/16',
      prefixListId: null,
      type: 'static',
      state: 'blackhole',
      attachments: [],
    });
    expect(routes).toContainEqual(
      expect.objectContaining({ destination: '10.216.0.0/16', type: 'propagated' }),
    );
    expect((await live.send(tablePath, 'DELETE')).status).toBeGreaterThanOrEqual(400);

    const removed = await Promise.all([
      live.send(`${tablePath}/routes?destination=${encodeURIComponent('10.51.0.0/16')}`, 'DELETE'),
      live.send(`${tablePath}/propagations/${attachmentId}`, 'DELETE'),
      live.send(`${tablePath}/associations/${attachmentId}`, 'DELETE'),
    ]);
    expect(removed.map(({ status }) => status)).toEqual([204, 204, 204]);
    const removedAgain = await live.send(
      `${tablePath}/routes?destination=${encodeURIComponent('10.51.0.0/16')}`,
      'DELETE',
    );
    expect(removedAgain).toMatchObject({
      status: 404,
      body: { error: { message: expect.stringContaining('has no static route for 10.51.0.0/16') } },
    });
    await waitUntil(
      async () => (await readTable(routeTableId)).associations.length === 0,
      'the association to end',
    );
    expect((await live.send(tablePath, 'DELETE')).status).toBe(204);
  });
});
