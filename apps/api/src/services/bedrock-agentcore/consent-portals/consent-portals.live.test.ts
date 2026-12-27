import { expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { deleteLiveRole, sendLive, waitFor } from '../agentcore-live-helpers.js';
import type { ConsentPortalDto } from './consent-portals-service.js';

const TIMEOUT_MS = 60_000;
/** The emulator does not look for the OAuth client of a portal. */
const PROVIDER_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/oauth2credentialprovider/lc-ac-none';

describeLive('Consent portals', () => {
  it(
    'should create, change and delete a consent portal',
    async () => {
      const name = uniqueName('lc-ac-portal');
      let gatewayPath = '';
      let path = '';
      const portalOf = (body: unknown) =>
        (body as { consentPortal: ConsentPortalDto }).consentPortal;
      const waitUntilActive = () =>
        waitFor(
          async () => portalOf((await sendLive(path)).body),
          ({ status }) => status === 'ACTIVE',
        );
      const save = async (body: object) => (await sendLive(path, 'PATCH', body)).status;

      try {
        const role = await sendLive('/service-roles', 'POST', { roleName: name });
        const { arn: roleArn } = (role.body as { role: { arn: string } }).role;
        const gateway = await sendLive('/gateways', 'POST', {
          name,
          roleArn,
          authorizer: { type: 'AWS_IAM' },
        });
        expect(gateway.status).toBe(201);
        const gatewayId = (gateway.body as { gateway: { id: string } }).gateway.id;
        gatewayPath = `/gateways/${gatewayId}`;

        const identityProvider = {
          credentialProviderArn: PROVIDER_ARN,
          scopes: ['openid'],
          audience: 'shop',
        };
        const input = { name, description: 'Sign in', gatewayId, identityProvider, roleArn };
        const created = await sendLive('/consent-portals', 'POST', input);
        expect(created.status, JSON.stringify(created.body)).toBe(201);
        const { id } = portalOf(created.body);
        path = `/consent-portals/${id}`;
        expect(await waitUntilActive()).toMatchObject({ ...input, id, statusReason: null });
        expect((await sendLive('/consent-portals', 'POST', input)).status).toBe(409);
        const list = (await sendLive('/consent-portals')).body as { consentPortals: object[] };
        expect(list.consentPortals).toContainEqual(expect.objectContaining({ id, gatewayId }));

        const changed = {
          description: '',
          identityProvider: { ...identityProvider, scopes: ['openid', 'email'], audience: null },
          loaded: { description: 'Sign in', identityProvider },
        };
        expect(await save(changed)).toBe(200);
        expect(await waitUntilActive()).toMatchObject({
          description: null,
          identityProvider: changed.identityProvider,
          roleArn,
        });
        expect(await save(changed)).toBe(409);

        expect((await sendLive(path, 'DELETE')).status).toBe(204);
        await waitFor(
          async () => (await sendLive(path)).status,
          (status) => status === 404,
        );
        path = '';
      } finally {
        if (path) await sendLive(path, 'DELETE');
        if (gatewayPath) {
          await waitFor(
            async () => (await sendLive(gatewayPath, 'DELETE')).status,
            (status) => status === 204 || status === 404,
          );
        }
        await deleteLiveRole(name);
      }
    },
    TIMEOUT_MS,
  );
});
