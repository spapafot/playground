import { describe, expect, it, vi } from 'vitest';
import { waitUntil } from './wait.js';

describe('waitUntil', () => {
  it('should poll until the check answers true', async () => {
    // Arrange
    const check = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);

    // Act
    await waitUntil(check, 'the gateway', { intervalMs: 1, timeoutMs: 1000 });

    // Assert
    expect(check).toHaveBeenCalledTimes(3);
  });

  it('should throw WAIT_TIMEOUT when the check never answers true', async () => {
    // Arrange
    const check = vi.fn<() => Promise<boolean>>().mockResolvedValue(false);

    // Act
    const waiting = waitUntil(check, 'the NAT gateways to be deleted', {
      intervalMs: 1,
      timeoutMs: 5,
    });

    // Assert
    await expect(waiting).rejects.toMatchObject({
      name: 'WAIT_TIMEOUT',
      message: 'Timed out waiting for the NAT gateways to be deleted.',
    });
  });
});
