import {
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListAttachedRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { PublishVersionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import type { FunctionDetail } from '../functions/function-mappers.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { CapacityProvider, CapacityProviderDetail } from './capacity-providers-service.js';

const live = createLambdaLiveContext();
const iam = live.client('capacity-iam', (config) => new IAMClient(config));
const lambda = live.client('capacity-lambda', (config) => new LambdaClient(config));
const MAX_VCPUS = 16;
const TARGET_CPU = 70;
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

async function createProvider(): Promise<CapacityProvider> {
  const { subnets } = await live.expectOk<{ subnets: { subnetId: string; vpcId: string }[] }>(
    '/ec2/network/subnets',
  );
  const { securityGroups } = await live.expectOk<{
    securityGroups: { groupId: string; vpcId: string }[];
  }>('/ec2/network/security-groups');
  const group = securityGroups.find((item) => item.vpcId === subnets[0]?.vpcId);
  const name = live.uniqueName();
  const { capacityProvider } = await live.expectOk<{ capacityProvider: CapacityProvider }>(
    '/lambda/capacity-providers',
    'POST',
    {
      name,
      subnetIds: [subnets[0]?.subnetId],
      securityGroupIds: [group?.groupId],
      operatorRole: { type: 'create' },
      tags: { suite: 'live' },
    },
  );
  live.onCleanUp(() => deleteOperatorRole(capacityProvider.operatorRoleArn));
  live.onCleanUp(() => live.send(`/lambda/capacity-providers/${name}`, 'DELETE'));
  return capacityProvider;
}

async function getProvider(name: string): Promise<CapacityProviderDetail> {
  const body = await live.expectOk<{ capacityProvider: CapacityProviderDetail }>(
    `/lambda/capacity-providers/${name}`,
  );
  return body.capacityProvider;
}

describeLive('Lambda capacity providers against the emulator', () => {
  it(
    'should create a provider with a new operator role, change its scaling and delete it',
    async () => {
      // Arrange
      const { name } = await createProvider();
      await live.waitFor(
        'the provider to be active',
        async () => (await getProvider(name)).state === 'Active',
      );

      // Act
      await live.expectOk(`/lambda/capacity-providers/${name}`, 'PATCH', {
        maxVCpuCount: MAX_VCPUS,
        targetCpuUtilization: TARGET_CPU,
      });
      const updated = await getProvider(name);
      // Lambda takes the scaling as a whole: one change keeps the rest
      await live.expectOk(`/lambda/capacity-providers/${name}`, 'PATCH', {
        maxVCpuCount: 2 * MAX_VCPUS,
      });
      const enlarged = await getProvider(name);
      await live.expectOk(`/lambda/capacity-providers/${name}`, 'PATCH', { maxVCpuCount: null });
      const unlimited = await getProvider(name);
      await live.expectOk(`/lambda/capacity-providers/${name}`, 'DELETE');
      const { capacityProviders } = await live.expectOk<{ capacityProviders: CapacityProvider[] }>(
        '/lambda/capacity-providers',
      );

      // Assert
      expect(updated).toMatchObject({
        architecture: 'x86_64',
        maxVCpuCount: MAX_VCPUS,
        targetCpuUtilization: TARGET_CPU,
      });
      expect(enlarged).toEqual({
        ...updated,
        maxVCpuCount: 2 * MAX_VCPUS,
        lastModified: enlarged.lastModified,
      });
      expect(unlimited).toMatchObject({ maxVCpuCount: null, targetCpuUtilization: TARGET_CPU });
      expect(capacityProviders.map((provider) => provider.name)).not.toContain(name);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should run a published version of a function and refuse to delete the provider in use',
    async () => {
      // Arrange
      const { name, arn } = await createProvider();
      await live.waitFor(
        'the provider to be active',
        async () => (await getProvider(name)).state === 'Active',
      );
      const functionName = await live.createFunction({ settings: { capacityProviderArn: arn } });

      // Act
      await lambda.send(new PublishVersionCommand({ FunctionName: functionName }));
      const detail = await live.waitFor('the version to be listed', async () => {
        const provider = await getProvider(name);
        return provider.functionVersions.length > 0 && provider;
      });
      const deletion = await live.send(`/lambda/capacity-providers/${name}`, 'DELETE');
      const { function: created } = await live.expectOk<{ function: FunctionDetail }>(
        `/lambda/functions/${functionName}`,
      );

      // Assert
      expect(detail.functionVersions.map((version) => version.functionArn)).toContainEqual(
        expect.stringContaining(`:function:${functionName}:1`),
      );
      expect(deletion.status).toBe(HTTP_CONFLICT);
      expect(created.capacityProviderArn).toBe(arn);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
