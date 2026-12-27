import { expect, it } from 'vitest';
import { serviceModules } from './services/index.js';
import { describeLive, liveApp } from './test/live-emulator.js';

const EMULATOR_ACCOUNT_ID = '000000000000';

interface ServicesBody {
  services: { id: string; resourceCount: number | null }[];
}

describeLive('API against the live emulator', () => {
  it('should report a connected emulator from the health route', async () => {
    const app = liveApp();

    const response = await app.request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'connected',
      accountId: EMULATOR_ACCOUNT_ID,
      userArn: expect.stringContaining(`::${EMULATOR_ACCOUNT_ID}:`) as string,
      error: null,
    });
  });

  it('should count resources for every service module', async () => {
    const app = liveApp();

    const response = await app.request('/api/services');

    expect(response.status).toBe(200);
    const body = (await response.json()) as ServicesBody;
    expect(body.services.map((service) => service.id)).toEqual(
      serviceModules.map((serviceModule) => serviceModule.id),
    );
    // Listing the services without a number names the ones whose count call failed
    const servicesWithoutCount = body.services.filter(
      (service) => typeof service.resourceCount !== 'number',
    );
    expect(servicesWithoutCount).toEqual([]);
  });
});
