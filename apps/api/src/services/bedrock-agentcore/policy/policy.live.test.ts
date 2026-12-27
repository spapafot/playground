import { expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { deleteLiveRole, sendLive, underscoreName, waitFor } from '../agentcore-live-helpers.js';
import type { GatewayDto } from '../tools/gateways-service.js';
import type { PolicyDto } from './policies-service.js';
import type { PolicyEngineDto } from './policy-engines-service.js';

const STATEMENT = 'permit(principal, action, resource is AgentCore::Gateway);';

async function createEngine(): Promise<PolicyEngineDto> {
  const created = await sendLive('/policy-engines', 'POST', {
    name: underscoreName('lc_ac_engine'),
    description: 'First',
    tags: { team: 'lc' },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const { id } = (created.body as unknown as { policyEngine: PolicyEngineDto }).policyEngine;
  return readEngine(id);
}

function readEngine(id: string): Promise<PolicyEngineDto> {
  return waitFor(
    async () => {
      const { body } = await sendLive(`/policy-engines/${id}`);
      return (body as unknown as { policyEngine: PolicyEngineDto }).policyEngine;
    },
    ({ status }) => status === 'ACTIVE',
  );
}

function readPolicy(path: string): Promise<PolicyDto> {
  return waitFor(
    async () => ((await sendLive(path)).body as unknown as { policy: PolicyDto }).policy,
    ({ status }) => status === 'ACTIVE',
  );
}

async function deletePolicyAndEngine(policyPath: string, enginePath: string): Promise<void> {
  if (policyPath) {
    await sendLive(policyPath, 'DELETE');
    await waitFor(
      async () => (await sendLive(policyPath)).status,
      (status) => status === 404,
    );
  }
  expect((await sendLive(enginePath, 'DELETE')).status).toBe(204);
}

describeLive('policy engines and policies', () => {
  it('should keep what a save does not name, and refuse one from an old page', async () => {
    // Arrange
    const engine = await createEngine();
    const enginePath = `/policy-engines/${engine.id}`;
    let policyPath = '';
    try {
      const created = await sendLive(`${enginePath}/policies`, 'POST', {
        name: underscoreName('lc_ac_policy'),
        description: 'Everything',
        enforcementMode: 'ACTIVE',
        statement: STATEMENT,
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      policyPath = `${enginePath}/policies/${(created.body as unknown as { policy: PolicyDto }).policy.id}`;
      const { updatedAt } = await readPolicy(policyPath);

      // Act
      const loaded = { updatedAt };
      const saved = await sendLive(policyPath, 'PATCH', { enforcementMode: 'LOG_ONLY', loaded });
      const policy = await readPolicy(policyPath);
      const refused = await sendLive(policyPath, 'PATCH', { description: 'Old', loaded });
      const refusedDelete = await sendLive(enginePath, 'DELETE');
      const savedEngine = await sendLive(enginePath, 'PATCH', {
        description: 'Second',
        loaded: { description: 'First' },
      });

      // Assert
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect(policy).toMatchObject({
        description: 'Everything',
        enforcementMode: 'LOG_ONLY',
        statement: STATEMENT,
      });
      expect(refused).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(refusedDelete.status).toBe(409);
      expect(savedEngine.body).toMatchObject({ policyEngine: { description: 'Second' } });
    } finally {
      await deletePolicyAndEngine(policyPath, enginePath);
    }
  });

  it('should give a gateway a policy engine and take it away again', async () => {
    // Arrange
    const roleName = uniqueName('lc-ac-policy');
    const { body: roleBody } = await sendLive('/service-roles', 'POST', { roleName });
    const { arn: roleArn } = (roleBody as unknown as { role: { arn: string } }).role;
    const engine = await createEngine();
    const { body } = await sendLive('/gateways', 'POST', {
      name: uniqueName('lc-ac-policy'),
      description: 'Stays',
      roleArn,
      authorizer: { type: 'AWS_IAM' },
    });
    const { id } = (body as unknown as { gateway: GatewayDto }).gateway;
    const gatewayPath = `/gateways/${id}`;
    const isReady = async () =>
      waitFor(
        async () =>
          ((await sendLive(gatewayPath)).body as unknown as { gateway: GatewayDto }).gateway,
        ({ status }) => status === 'READY',
      );
    try {
      await isReady();
      const policyEngine = { arn: engine.arn, mode: 'ENFORCE' };

      // Act
      const added = await sendLive(gatewayPath, 'PATCH', {
        policyEngine,
        loaded: { policyEngine: null },
      });
      const gateway = await isReady();
      const { body: associated } = await sendLive(`/policy-engines/${engine.id}/gateways`);
      const refused = await sendLive(gatewayPath, 'PATCH', {
        policyEngine: null,
        loaded: { policyEngine: null },
      });
      const removed = await sendLive(gatewayPath, 'PATCH', {
        policyEngine: null,
        loaded: { policyEngine },
      });

      // Assert
      expect(added.status, JSON.stringify(added.body)).toBe(200);
      expect(gateway).toMatchObject({ description: 'Stays', policyEngine });
      expect(associated).toEqual({ gateways: [expect.objectContaining({ id, mode: 'ENFORCE' })] });
      expect(refused.status).toBe(409);
      expect(removed.body).toMatchObject({ gateway: { description: 'Stays', policyEngine: null } });
    } finally {
      await isReady();
      await sendLive(gatewayPath, 'DELETE');
      await deletePolicyAndEngine('', `/policy-engines/${engine.id}`);
      await deleteLiveRole(roleName);
    }
  });
});
