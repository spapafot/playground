import { expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import {
  deleteLiveRole,
  sendLive,
  sleep,
  underscoreName,
  waitFor,
} from '../agentcore-live-helpers.js';
import type { AbTestDto } from './ab-tests-service.js';

const TIMEOUT_MS = 60_000;
const EVALUATION_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:online-evaluation-config/lc_ac_none-abcdefghij';

const BUNDLE = {
  bundleArn:
    'arn:aws:bedrock-agentcore:us-east-1:000000000000:configuration-bundle/lc_ac_none-abcdefghij',
  versionId: '5b8e11bf-7fa3-4714-9ff2-da4724d77ae4',
};

interface AbTestBody {
  abTest: AbTestDto;
}

describeLive('A/B tests', () => {
  it(
    'should create, change, start, stop and delete an A/B test',
    async () => {
      const name = underscoreName('lc_ac_ab');
      const roleName = name.replaceAll('_', '-');
      let gatewayPath = '';
      let path = '';
      const read = async () => ((await sendLive(path)).body as unknown as AbTestBody).abTest;
      const save = async (body: object) => (await sendLive(path, 'PATCH', body)).status;

      try {
        const role = await sendLive('/service-roles', 'POST', { roleName });
        const { arn: roleArn } = (role.body as { role: { arn: string } }).role;
        const gateway = await sendLive('/gateways', 'POST', {
          name: roleName,
          roleArn,
          authorizer: { type: 'AWS_IAM' },
        });
        expect(gateway.status).toBe(201);
        const gatewayId = (gateway.body as { gateway: { id: string } }).gateway.id;
        gatewayPath = `/gateways/${gatewayId}`;

        const variants = {
          control: { type: 'TARGET', targetName: 'stable' },
          treatment: { type: 'TARGET', targetName: 'next' },
          treatmentPercentage: 20,
        };
        const created = await sendLive('/ab-tests', 'POST', {
          name,
          gatewayId,
          variants,
          targetPath: '/shop',
          evaluation: { sharedArn: EVALUATION_ARN, controlArn: null, treatmentArn: null },
          roleArn,
        });
        expect(created.status).toBe(201);
        const { abTest } = created.body as unknown as AbTestBody;
        expect(abTest).toMatchObject({ name, gatewayId, variants, executionStatus: 'NOT_STARTED' });
        path = `/ab-tests/${encodeURIComponent(abTest.id)}`;

        const list = (await sendLive('/ab-tests')).body as { abTests: { id: string }[] };
        expect(list.abTests.map(({ id }) => id)).toContain(abTest.id);

        const start = { executionStatus: 'RUNNING', loaded: { executionStatus: 'NOT_STARTED' } };
        expect(await save(start)).toBe(200);
        expect(await save(start)).toBe(409);

        const changed = {
          description: 'Half of the traffic',
          variants: { ...variants, treatmentPercentage: 50 },
          targetPath: null,
          loaded: { description: null, variants, targetPath: '/shop' },
        };
        expect(await save(changed)).toBe(200);
        expect(await save(changed)).toBe(409);
        expect(await save({ executionStatus: 'STOPPED' })).toBe(200);
        const stored = await waitFor(read, ({ status }) => status === 'ACTIVE');
        expect(stored).toMatchObject({
          description: 'Half of the traffic',
          variants: { treatmentPercentage: 50 },
          targetPath: null,
          evaluation: { sharedArn: EVALUATION_ARN },
          executionStatus: 'STOPPED',
        });
        expect(stored.startedAt).not.toBeNull();
        expect(stored.stoppedAt).not.toBeNull();

        // A variant with a target and a bundle keeps both when only the traffic changes
        const both = {
          ...variants,
          control: { type: 'TARGET_AND_BUNDLE', targetName: 'stable', ...BUNDLE },
        };
        expect(await save({ variants: both })).toBe(200);
        expect((await read()).variants).toEqual(both);
        const shifted = { ...both, treatmentPercentage: 70 };
        expect(await save({ variants: shifted, loaded: { variants: both } })).toBe(200);
        expect((await read()).variants).toEqual(shifted);

        expect((await sendLive(path, 'DELETE')).status).toBe(204);
        await sleep(200);
        expect((await sendLive(path)).status).toBe(404);
        path = '';
      } finally {
        if (path) await sendLive(path, 'DELETE');
        if (gatewayPath) {
          await waitFor(
            async () => (await sendLive(gatewayPath, 'DELETE')).status,
            (status) => status === 204 || status === 404,
          );
        }
        await deleteLiveRole(roleName);
      }
    },
    TIMEOUT_MS,
  );
});
