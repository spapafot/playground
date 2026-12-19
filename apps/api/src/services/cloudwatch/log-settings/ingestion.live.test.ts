import {
  CreateVpcEndpointCommand,
  DeleteVpcEndpointsCommand,
  DescribeSubnetsCommand,
  DescribeVpcsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;

const app = liveApp();
const config = loadConfig();
const getEc2Client = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-ingestion-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdGroups: string[] = [];
const createdEndpoints: string[] = [];

type Json = Record<string, unknown>;

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Json };
}

function groupPath(name: string): string {
  return `/log-groups/${encodeURIComponent(name)}`;
}

/** An interface endpoint for CloudWatch Logs in the default VPC, as syslog ingestion uses. */
async function createLogsEndpoint(name: string): Promise<string> {
  const client = getEc2Client();
  const vpcs = await client.send(
    new DescribeVpcsCommand({ Filters: [{ Name: 'isDefault', Values: ['true'] }] }),
  );
  const vpcId = vpcs.Vpcs?.[0]?.VpcId ?? '';
  const subnets = await client.send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'vpc-id', Values: [vpcId] }] }),
  );
  const endpoint = await client.send(
    new CreateVpcEndpointCommand({
      VpcId: vpcId,
      VpcEndpointType: 'Interface',
      ServiceName: 'com.amazonaws.us-east-1.logs',
      SubnetIds: [subnets.Subnets?.[0]?.SubnetId ?? ''],
      // A VPC takes one logs endpoint with private DNS; others (smoke runs) may hold it
      PrivateDnsEnabled: false,
      TagSpecifications: [{ ResourceType: 'vpc-endpoint', Tags: [{ Key: 'Name', Value: name }] }],
    }),
  );
  const endpointId = endpoint.VpcEndpoint?.VpcEndpointId ?? '';
  createdEndpoints.push(endpointId);
  return endpointId;
}

afterAll(async () => {
  for (const name of createdGroups) await call(groupPath(name), 'DELETE');
  if (createdEndpoints.length > 0) {
    await getEc2Client().send(new DeleteVpcEndpointsCommand({ VpcEndpointIds: createdEndpoints }));
  }
});

describeLive('Log group ingestion settings against the emulator', () => {
  it('should turn bearer token authentication on and off', async () => {
    // Arrange
    const group = `/lc-cw-lx/${uniqueName('bearer')}`;
    expect((await call('/log-groups', 'POST', { name: group })).status).toBe(HTTP_CREATED);
    createdGroups.push(group);

    // Act
    const enabled = await call(`${groupPath(group)}/bearer-token-authentication`, 'PUT', {
      enabled: true,
    });
    const afterEnable = await call(`${groupPath(group)}/settings`);
    await call(`${groupPath(group)}/bearer-token-authentication`, 'PUT', { enabled: false });
    const afterDisable = await call(`${groupPath(group)}/settings`);

    // Assert
    expect(enabled.status).toBe(HTTP_NO_CONTENT);
    expect(afterEnable.body.settings).toMatchObject({ bearerTokenAuthentication: true });
    expect(afterDisable.body.settings).toMatchObject({ bearerTokenAuthentication: false });
  });

  it('should add syslog ingestion through a VPC endpoint and remove it', async () => {
    // Arrange
    const group = `/lc-cw-lx/${uniqueName('syslog')}`;
    expect((await call('/log-groups', 'POST', { name: group })).status).toBe(HTTP_CREATED);
    createdGroups.push(group);
    const endpointId = await createLogsEndpoint(uniqueName('lc-cw-lx'));
    const syslogPath = `${groupPath(group)}/syslog-configurations`;

    // Act
    const endpoints = await call('/vpc-endpoints');
    const added = await call(syslogPath, 'POST', { vpcEndpointId: endpointId });
    const listed = await call(syslogPath);
    const settings = await call(`${groupPath(group)}/settings`);
    const removed = await call(`${syslogPath}/${endpointId}`, 'DELETE');
    const removedAgain = await call(`${syslogPath}/${endpointId}`, 'DELETE');

    // Assert
    expect(endpoints.body.vpcEndpoints).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: endpointId, type: 'Interface' })]),
    );
    expect(added.status).toBe(HTTP_NO_CONTENT);
    expect(listed.body.syslogConfigurations).toEqual([
      expect.objectContaining({ vpcEndpointId: endpointId, sourceType: 'VPCE' }),
    ]);
    expect(settings.body.settings).toMatchObject({ syslogIngestion: true });
    expect(removed.status).toBe(HTTP_NO_CONTENT);
    expect(removedAgain.status).toBe(HTTP_NOT_FOUND);
  });
});
