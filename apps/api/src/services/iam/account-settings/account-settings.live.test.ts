import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';
import type { PasswordPolicy, StsSettings } from './account-settings-service.js';

const BASE = '/api/iam';
const app = liveApp();
const POLICY: PasswordPolicy = {
  minimumPasswordLength: 10,
  requireUppercaseCharacters: true,
  requireLowercaseCharacters: false,
  requireNumbers: true,
  requireSymbols: false,
  maxPasswordAge: 90,
  hardExpiry: false,
  allowUsersToChangePassword: true,
  passwordReusePrevention: 3,
};

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

describeLive('IAM account settings against the emulator', () => {
  afterAll(async () => {
    // These are account-wide, so the defaults come back for the other tests
    await send('/account-alias', 'DELETE');
    await send('/password-policy', 'DELETE');
    await send('/sts-settings', 'PUT', { globalEndpointTokenVersion: 'v1Token' });
  });

  it('should set, replace and delete the account alias', async () => {
    expect((await send('/account-alias', 'PUT', { alias: 'lc-iam-alias-a' })).status).toBe(204);
    expect((await send('/account-alias', 'PUT', { alias: 'lc-iam-alias-b' })).status).toBe(204);
    expect(await readJson('/account-alias')).toEqual({ alias: 'lc-iam-alias-b' });

    expect((await send('/account-alias', 'DELETE')).status).toBe(204);
    expect(await readJson('/account-alias')).toEqual({ alias: null });
  });

  it('should save a custom password policy and go back to the default', async () => {
    expect((await send('/password-policy', 'PUT', POLICY)).status).toBe(204);
    expect(await readJson('/password-policy')).toEqual({ passwordPolicy: POLICY });

    expect((await send('/password-policy', 'DELETE')).status).toBe(204);
    expect(await readJson('/password-policy')).toEqual({ passwordPolicy: null });
  });

  it('should switch the global endpoint token version', async () => {
    const v2: StsSettings = { globalEndpointTokenVersion: 'v2Token' };
    expect((await send('/sts-settings', 'PUT', v2)).status).toBe(204);
    expect(await readJson('/sts-settings')).toEqual({ stsSettings: v2 });
  });
});
