import { expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { deleteLiveRole, sendLive, underscoreName, waitFor } from '../agentcore-live-helpers.js';
import type { AgentRuntimeDto } from '../runtime/agent-runtimes-service.js';
import type { CapacityProviderDto } from './capacity-providers-service.js';

const TEST_TIMEOUT_MS = 60_000;
const IMAGE = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-capacity:v1';

function readProvider(id: string): Promise<CapacityProviderDto> {
  return waitFor(
    async () =>
      (await sendLive(`/capacity-providers/${id}`)).body?.capacityProvider as CapacityProviderDto,
    ({ status }) => status === 'READY',
  );
}

async function deleteAndWait(path: string): Promise<void> {
  expect((await sendLive(path, 'DELETE')).status).toBe(204);
  await waitFor(
    async () => (await sendLive(path)).status,
    (status) => status === 404,
  );
}

describeLive('capacity providers (live)', () => {
  it(
    'should be used by an agent, and be deleted only without one',
    async () => {
      // Arrange
      const roleName = uniqueName('lc-ac-capacity-role');
      const role = await sendLive('/service-roles', 'POST', { roleName });
      const { arn: roleArn } = role.body?.role as { arn: string };
      let path = '';
      let agentPath = '';
      try {
        const created = await sendLive('/capacity-providers', 'POST', {
          name: underscoreName('lc_ac_capacity'),
          description: 'First',
          operatorRoleArn: roleArn,
          operatingSystem: 'LINUX_ARM64',
          instanceTypes: ['m7g.large'],
          subnetIds: ['subnet-0123456789abcdef0'],
          securityGroupIds: ['sg-0123456789abcdef0'],
          volumes: [{ name: 'data', sizeGiB: 20 }],
          idleInstanceTimeoutSeconds: 600,
        });
        expect(created.status, JSON.stringify(created.body)).toBe(201);
        const { id, arn } = created.body?.capacityProvider as CapacityProviderDto;
        path = `/capacity-providers/${id}`;
        const opened = await readProvider(id);

        // Act
        const change = { description: 'Second', loaded: { description: opened.description } };
        const saved = await sendLive(path, 'PATCH', change);
        const refused = await sendLive(path, 'PATCH', { ...change, description: 'Third' });
        const changed = await readProvider(id);
        const agent = await sendLive('/agent-runtimes', 'POST', {
          name: underscoreName('lc_ac_capacity'),
          roleArn,
          source: { type: 'CONTAINER', containerUri: IMAGE },
          capacityProviderArn: arn,
        });
        expect(agent.status, JSON.stringify(agent.body)).toBe(201);
        const runtime = agent.body?.agentRuntime as AgentRuntimeDto;
        agentPath = `/agent-runtimes/${runtime.id}`;
        const versions = await sendLive(`${path}/agent-versions`);
        const deletedInUse = await sendLive(path, 'DELETE');

        // Assert
        expect(opened).toMatchObject({
          description: 'First',
          operatingSystem: 'LINUX_ARM64',
          instanceTypes: ['m7g.large'],
          volumes: [{ name: 'data', sizeGiB: 20, volumeType: 'gp3' }],
          idleInstanceTimeoutSeconds: 600,
          otherSettings: [],
        });
        expect(saved.status, JSON.stringify(saved.body)).toBe(200);
        expect(refused.body?.error).toMatchObject({ code: 'ChangedSinceOpened' });
        expect(changed).toEqual({
          ...opened,
          description: 'Second',
          updatedAt: changed.updatedAt,
        });
        expect(runtime.capacityProviderArn).toBe(arn);
        expect(versions.body?.agentVersions).toMatchObject([{ agentId: runtime.id, version: '1' }]);
        expect(deletedInUse.status).toBe(400);
      } finally {
        // The agent goes first: the service keeps a capacity provider that is in use
        if (agentPath) await deleteAndWait(agentPath);
        if (path) await deleteAndWait(path);
        await deleteLiveRole(roleName);
      }
    },
    TEST_TIMEOUT_MS,
  );
});
