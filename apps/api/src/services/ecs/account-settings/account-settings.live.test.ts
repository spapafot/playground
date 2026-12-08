import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';
import type { AccountSettingsView } from './account-settings-service.js';

const BASE = '/api/ecs/account-settings';
const app = liveApp();
const ROOT_PRINCIPAL = 'arn:aws:iam::000000000000:root';

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readSettings(): Promise<AccountSettingsView> {
  const response = await send('');
  expect(response.status).toBe(200);
  return ((await response.json()) as { accountSettings: AccountSettingsView }).accountSettings;
}

function settingOf(view: AccountSettingsView, name: string) {
  return view.settings.find((setting) => setting.name === name);
}

describeLive('ECS account settings against the emulator', () => {
  afterAll(async () => {
    // The caller's own value goes; the account default shows again
    await send('/fargateTaskRetirementWaitPeriod', 'DELETE');
  });

  it('should answer the caller and the settings of the console page', async () => {
    const view = await readSettings();

    expect(view.principalArn).toMatch(/^arn:aws:iam::000000000000:/);
    expect(view.settings.map((setting) => setting.name)).toEqual(
      expect.arrayContaining([
        'awsvpcTrunking',
        'containerInsights',
        'guardDutyActivate',
        'tagResourceAuthorization',
        'defaultLogDriverMode',
        'fargateTaskRetirementWaitPeriod',
        'fargateEventWindows',
      ]),
    );
  });

  it('should store a change for the caller and bring the default back on reset', async () => {
    const before = settingOf(await readSettings(), 'fargateTaskRetirementWaitPeriod');
    const newValue = before?.value === '14' ? '0' : '14';

    const putResponse = await send('', 'PUT', {
      settings: [{ name: 'fargateTaskRetirementWaitPeriod', value: newValue }],
    });
    const changed = settingOf(await readSettings(), 'fargateTaskRetirementWaitPeriod');
    const resetResponse = await send('/fargateTaskRetirementWaitPeriod', 'DELETE');
    const restored = settingOf(await readSettings(), 'fargateTaskRetirementWaitPeriod');

    expect(putResponse.status).toBe(204);
    expect(changed?.value).toBe(newValue);
    expect(changed?.principalArn).not.toBe(ROOT_PRINCIPAL);
    expect(resetResponse.status).toBe(204);
    expect(restored?.principalArn).toBe(ROOT_PRINCIPAL);
  });
});
