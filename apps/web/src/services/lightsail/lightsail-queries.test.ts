import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi } from '../../test/test-utils';
import { detachDiskAndWait } from './lightsail-queries';
import { testDisk } from './lightsail-test-data';

const DISK = 'lc-ls-disk-1';
const DETACH_PATH = `/api/lightsail/disks/${DISK}/detach`;
const attached = testDisk({ name: DISK, isAttached: true, attachedTo: 'lc-ls-web-1' });
const detached = testDisk({ name: DISK });

describe('detachDiskAndWait', () => {
  it('should keep reading the disks until the emulator reports the disk detached', async () => {
    // Arrange
    const answers = [[attached], [attached], [detached]];
    const fetchMock = mockApi({
      [`POST ${DETACH_PATH}`]: { status: 204 },
      '/api/lightsail/disks': () => ({ body: { disks: answers.shift() ?? [detached] } }),
    });

    // Act
    await detachDiskAndWait(DISK, { intervalMs: 1 });

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', DETACH_PATH)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'GET', '/api/lightsail/disks')).toHaveLength(3);
  });

  it('should stop waiting without failing when the disks cannot be read', async () => {
    mockApi({ [`POST ${DETACH_PATH}`]: { status: 204 } });

    await expect(detachDiskAndWait(DISK, { intervalMs: 1 })).resolves.toBeUndefined();
  });

  it('should fail when the detach itself is refused', async () => {
    mockApi({
      [`POST ${DETACH_PATH}`]: {
        status: 409,
        body: { error: { code: 'OperationFailureException', message: 'stop the instance' } },
      },
    });

    await expect(detachDiskAndWait(DISK, { intervalMs: 1 })).rejects.toMatchObject({
      status: 409,
    });
  });
});
