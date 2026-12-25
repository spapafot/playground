import {
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListAttachedRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type {
  NetworkConnectorDetail,
  NetworkConnectorSummary,
} from './network-connectors-service.js';

const live = createLambdaLiveContext();
const iam = live.client('connectors-iam', (config) => new IAMClient(config));
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

async function deleteOperatorRole(roleArn: string): Promise<void> {
  const roleName = roleArn.slice(roleArn.lastIndexOf('/') + 1);
  const { AttachedPolicies: policies = [] } = await iam.send(
    new ListAttachedRolePoliciesCommand({ RoleName: roleName }),
  );
  for (const { PolicyArn } of policies) {
    await iam.send(new DetachRolePolicyCommand({ RoleName: roleName, PolicyArn }));
  }
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

async function defaultNetwork() {
  const { subnets } = await live.expectOk<{ subnets: { subnetId: string; vpcId: string }[] }>(
    '/ec2/network/subnets',
  );
  const { securityGroups } = await live.expectOk<{
    securityGroups: { groupId: string; vpcId: string }[];
  }>('/ec2/network/security-groups');
  const vpcSubnets = subnets.filter((subnet) => subnet.vpcId === subnets[0]?.vpcId);
  const group = securityGroups.find((item) => item.vpcId === subnets[0]?.vpcId);
  return { subnetIds: vpcSubnets.map((subnet) => subnet.subnetId), groupId: group?.groupId ?? '' };
}

describeLive('Lambda network connectors (live)', () => {
  it(
    'should create a connector with a new operator role, update it to a new version and delete it',
    async () => {
      const { subnetIds, groupId } = await defaultNetwork();
      const name = live.uniqueName();
      const settings = {
        subnetIds: subnetIds.slice(0, 2),
        securityGroupIds: [groupId],
        networkProtocol: 'IPv4',
        computeResourceType: 'WebFunction',
      };
      await live.expectOk('/lambda/network-connectors', 'POST', {
        name,
        ...settings,
        operatorRole: { type: 'create' },
      });
      const path = `/lambda/network-connectors/${name}`;
      // Deleting a connector that is already gone answers 404, which the clean-up ignores
      live.onCleanUp(() => live.send(path, 'DELETE'));
      const created = await live.waitFor('the connector to be active', async () => {
        const { networkConnector } = await live.expectOk<{
          networkConnector: NetworkConnectorDetail;
        }>(path);
        return networkConnector.state === 'ACTIVE' ? networkConnector : undefined;
      });
      live.onCleanUp(() => deleteOperatorRole(created.operatorRoleArn ?? ''));
      expect(created).toMatchObject({ ...settings, latestVersion: 1 });

      const duplicate = await live.send('/lambda/network-connectors', 'POST', {
        name,
        ...settings,
        operatorRole: { type: 'existing', roleArn: created.operatorRoleArn },
      });
      expect(duplicate.status).toBe(HTTP_CONFLICT);

      // A connector for Web Functions only is not offered to MicroVMs
      const names = async (serves: string) => {
        const { networkConnectors } = await live.expectOk<{
          networkConnectors: NetworkConnectorSummary[];
        }>(`/lambda/network-connectors?serves=${serves}`);
        return networkConnectors.map((connector) => connector.name);
      };
      expect(await names('WebFunction')).toContain(name);
      expect(await names('MicroVm')).not.toContain(name);

      // Lambda takes the settings as a whole: what the save does not name stays
      await live.expectOk(path, 'PUT', {
        subnetIds: subnetIds.slice(0, 1),
        computeResourceType: null,
        loaded: settings,
      });
      const outdated = await live.send(path, 'PUT', {
        networkProtocol: 'DualStack',
        loaded: settings,
      });
      expect(outdated).toMatchObject({
        status: HTTP_CONFLICT,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      const { networkConnector: updated } = await live.expectOk<{
        networkConnector: NetworkConnectorDetail;
      }>(path);
      expect(updated.subnetIds).toEqual(subnetIds.slice(0, 1));
      expect(updated).toMatchObject({
        securityGroupIds: settings.securityGroupIds,
        networkProtocol: settings.networkProtocol,
        computeResourceType: null,
      });
      expect(updated.versions.map((version) => version.version)).toEqual([2, 1]);

      const { networkConnectors } = await live.expectOk<{
        networkConnectors: NetworkConnectorSummary[];
      }>('/lambda/network-connectors');
      expect(networkConnectors.map((connector) => connector.name)).toContain(name);

      await live.expectOk(path, 'DELETE');
      await live.waitFor('the connector to be gone', async () => {
        const response = await live.send(path);
        return response.status === HTTP_NOT_FOUND;
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
