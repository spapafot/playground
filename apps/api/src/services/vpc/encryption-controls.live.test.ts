import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { EncryptionControlDetail } from './encryption-controls/encryption-controls-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const CONTROLS = 'vpc/encryption-controls';
const SETTLE_TIMEOUT_MS = 10_000;

interface ControlAnswer {
  encryptionControl: EncryptionControlDetail;
}

describeLive('VPC encryption controls', () => {
  const live = createLiveVpcContext('encryption');

  it('should create a control, enforce it with an exclusion and delete it', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.244.0.0/16');
    const name = live.name();
    const readControl = async (path: string) =>
      (await live.send<ControlAnswer>(path)).body.encryptionControl;

    // Act
    const created = await live.send<ControlAnswer>(CONTROLS, 'POST', { vpcId, name });
    const path = `${CONTROLS}/${created.body.encryptionControl.encryptionControlId}`;
    const second = await live.send(CONTROLS, 'POST', { vpcId });
    const enforced = await live.send(path, 'PUT', {
      mode: 'enforce',
      exclusions: ['nat-gateway'],
      previousExclusions: [],
    });
    await expect
      .poll(async () => (await readControl(path)).state, { timeout: SETTLE_TIMEOUT_MS })
      .toBe('available');
    const control = await readControl(path);
    const blocking = await live.send(`${path}/blocking-resources`);
    const monitored = await live.send(path, 'PUT', { mode: 'monitor' });
    const deleted = await live.send(path, 'DELETE');
    const readAgain = await live.send(path);

    // Assert
    expect(created).toMatchObject({
      status: 201,
      body: { encryptionControl: { name, vpcId, mode: 'monitor' } },
    });
    expect(second.status).toBe(400);
    expect([enforced.status, monitored.status, deleted.status]).toEqual([204, 204, 204]);
    expect(control).toMatchObject({ mode: 'enforce' });
    expect(control.exclusions).toContainEqual({ type: 'nat-gateway', state: 'enabled' });
    expect(control.exclusions).toContainEqual({ type: 'internet-gateway', state: 'disabled' });
    expect(blocking.body).toEqual({ blockingResources: [] });
    expect(readAgain.status).toBe(404);
  });
});
