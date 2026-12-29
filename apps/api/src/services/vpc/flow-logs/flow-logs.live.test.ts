import { expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLiveVpcContext } from '../vpc-live-context.js';
import { waitUntil } from '../vpcs/wait.js';
import type { FlowLogSummary } from './flow-logs-service.js';

const live = createLiveVpcContext('flow-logs');

function createInput(resourceId: string, destination: object): object {
  return {
    resourceIds: [resourceId],
    trafficType: 'ALL',
    maxAggregationInterval: 60,
    destination,
  };
}

async function list(resourceId: string): Promise<FlowLogSummary[]> {
  const { body } = await live.send<{ flowLogs: FlowLogSummary[] }>(
    `vpc/flow-logs?resourceId=${resourceId}`,
  );
  return body.flowLogs;
}

describeLive('Flow logs against the emulator', () => {
  it('should create a flow log with a new role and refuse the same one again', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.77.0.0/16');
    const logGroupName = `/lc-vpc/${live.name()}`;
    const roleName = live.name();
    const secondRoleName = live.name();
    live.onCleanup(() =>
      live.send(`cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE'),
    );
    live.onCleanup(() => live.send(`iam/roles/${roleName}`, 'DELETE'));
    const destination = (newRoleName: string) => ({
      type: 'cloud-watch-logs',
      logGroupName,
      role: { newRoleName },
    });

    // Act
    const created = await live.send<{ flowLogIds: string[] }>(
      'vpc/flow-logs',
      'POST',
      createInput(vpcId, destination(roleName)),
    );
    const again = await live.send(
      'vpc/flow-logs',
      'POST',
      createInput(vpcId, destination(secondRoleName)),
    );
    const { body: roles } = await live.send<{ roles: Array<{ name: string }> }>(
      'vpc/service-roles',
    );
    const flowLogs = await list(vpcId);
    const deleted = await live.send(`vpc/flow-logs/${created.body.flowLogIds[0]}`, 'DELETE');

    // Assert
    expect([created.status, again.status, deleted.status]).toEqual([201, 400, 204]);
    expect(flowLogs).toMatchObject([
      { resourceId: vpcId, destination: logGroupName, maxAggregationInterval: 60 },
    ]);
    const roleNames = roles.roles.map((role) => role.name);
    expect(roleNames).toContain(roleName);
    expect(roleNames).not.toContain(secondRoleName);
    expect(await list(vpcId)).toEqual([]);
  });

  it('should create, list and delete the flow log of a network interface', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.77.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.77.1.0/24');
    const { body } = await live.send<{ networkInterface: { networkInterfaceId: string } }>(
      'ec2/network-interfaces',
      'POST',
      { subnetId, description: live.name() },
    );
    const { networkInterfaceId } = body.networkInterface;
    live.onCleanup(() => live.send(`ec2/network-interfaces/${networkInterfaceId}`, 'DELETE'));
    const logGroupName = `/lc-vpc/${live.name()}`;
    const roleName = live.name();
    live.onCleanup(() =>
      live.send(`cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE'),
    );
    live.onCleanup(() => live.send(`iam/roles/${roleName}`, 'DELETE'));

    // Act
    const created = await live.send<{ flowLogIds: string[] }>(
      'vpc/flow-logs',
      'POST',
      createInput(networkInterfaceId, {
        type: 'cloud-watch-logs',
        logGroupName,
        role: { newRoleName: roleName },
      }),
    );
    const flowLogs = await list(networkInterfaceId);
    const subnetFlowLogs = await list(subnetId);
    const deleted = await live.send(`vpc/flow-logs/${created.body.flowLogIds[0]}`, 'DELETE');

    // Assert
    expect([created.status, deleted.status]).toEqual([201, 204]);
    expect(flowLogs).toMatchObject([{ resourceId: networkInterfaceId, status: 'ACTIVE' }]);
    expect(subnetFlowLogs).toEqual([]);
    expect(await list(networkInterfaceId)).toEqual([]);
  });

  it('should write Parquet files to an S3 bucket', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.77.0.0/16');
    const subnetId = await live.createSubnet(vpcId, '10.77.1.0/24');
    const { body } = await live.send<{ networkInterface: { networkInterfaceId: string } }>(
      'ec2/network-interfaces',
      'POST',
      { subnetId, description: live.name() },
    );
    const { networkInterfaceId } = body.networkInterface;
    live.onCleanup(() => live.send(`ec2/network-interfaces/${networkInterfaceId}`, 'DELETE'));
    const bucket = live.name();
    await live.send('s3/buckets', 'POST', { name: bucket });
    live.onCleanup(async () => {
      await live.send(`s3/buckets/${bucket}/empty`, 'POST');
      await live.send(`s3/buckets/${bucket}`, 'DELETE');
    });

    // Act
    const created = await live.send<{ flowLogIds: string[] }>(
      'vpc/flow-logs',
      'POST',
      createInput(networkInterfaceId, {
        type: 's3',
        bucketArn: `arn:aws:s3:::${bucket}`,
        fileFormat: 'parquet',
        hiveCompatiblePartitions: true,
        perHourPartition: false,
      }),
    );
    const flowLogId = created.body.flowLogIds[0] ?? '';
    live.onCleanup(() => live.send(`vpc/flow-logs/${flowLogId}`, 'DELETE'));

    // Assert: an interface without traffic gets records that say so
    expect(created.status).toBe(201);
    expect(await list(networkInterfaceId)).toMatchObject([{ fileFormat: 'parquet' }]);
    const today = new Date().toISOString().slice(0, 10).split('-');
    const prefix =
      'AWSLogs/aws-account-id=000000000000/aws-service=vpcflowlogs/aws-region=us-east-1/' +
      `year=${today[0]}/month=${today[1]}/day=${today[2]}/`;
    await waitUntil(async () => {
      const { body: listing } = await live.send<{ objects: Array<{ key: string }> }>(
        `s3/buckets/${bucket}/objects?prefix=${encodeURIComponent(prefix)}`,
      );
      return listing.objects.some(({ key }) => key.endsWith('.log.parquet'));
    }, 'a Parquet file');
  });

  it('should refuse a missing role and a missing bucket', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.77.0.0/16');

    // Act
    const missingRole = await live.send(
      'vpc/flow-logs',
      'POST',
      createInput(vpcId, {
        type: 'cloud-watch-logs',
        logGroupName: '/lc-vpc/none',
        role: { roleArn: 'arn:aws:iam::000000000000:role/lc-vpc-live-none' },
      }),
    );
    const missingBucket = await live.send(
      'vpc/flow-logs',
      'POST',
      createInput(vpcId, {
        type: 's3',
        bucketArn: 'arn:aws:s3:::lc-vpc-live-none',
        hiveCompatiblePartitions: false,
        perHourPartition: false,
      }),
    );

    // Assert
    expect(missingRole).toMatchObject({ status: 400, body: { error: { code: 'InvalidRole' } } });
    expect(missingBucket.status).toBe(400);
    expect(await list(vpcId)).toEqual([]);
  });
});
