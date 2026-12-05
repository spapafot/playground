import {
  CreatePlacementGroupCommand,
  DeletePlacementGroupCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { VpcSummary } from '../network/network-service.js';
import type { AccountAttributes, ResourceCounts } from './dashboard-service.js';

const NAME_PREFIX = 'lc-ec2-dash-pg';

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-dashboard-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdGroupNames = new Set<string>();

async function getJson<Body>(path: string): Promise<Body> {
  const response = await app.request(`/api/ec2${path}`);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

afterAll(async () => {
  for (const groupName of createdGroupNames) {
    await getSeedClient()
      .send(new DeletePlacementGroupCommand({ GroupName: groupName }))
      .catch(() => undefined);
  }
});

describeLive('EC2 dashboard against the emulator', () => {
  it('should count the resources of the Region', async () => {
    // The emulator is shared, so only counts this test controls are asserted exactly
    const groupName = uniqueName(NAME_PREFIX);
    await getSeedClient().send(
      new CreatePlacementGroupCommand({ GroupName: groupName, Strategy: 'spread' }),
    );
    createdGroupNames.add(groupName);

    const { resourceCounts } = await getJson<{ resourceCounts: ResourceCounts }>('/dashboard');

    expect(resourceCounts.placementGroups).toBeGreaterThanOrEqual(1);
    // The default VPC always has its default security group
    expect(resourceCounts.securityGroups).toBeGreaterThanOrEqual(1);
    expect(resourceCounts.instances).toBeGreaterThanOrEqual(resourceCounts.runningInstances);
    for (const count of Object.values(resourceCounts)) {
      expect(Number.isInteger(count)).toBe(true);
    }
  });

  it('should answer the default VPC of the account', async () => {
    const { vpcs } = await getJson<{ vpcs: VpcSummary[] }>('/network/vpcs');
    const defaultVpc = vpcs.find((vpc) => vpc.isDefault);

    const { accountAttributes } = await getJson<{ accountAttributes: AccountAttributes }>(
      '/dashboard/account-attributes',
    );

    expect(accountAttributes.defaultVpcId).toBe(defaultVpc?.vpcId ?? null);
  });
});
