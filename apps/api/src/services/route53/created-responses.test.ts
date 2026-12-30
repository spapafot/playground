import { describe, expect, it, vi } from 'vitest';
import { createDnssecRoutes } from './dnssec/routes.js';
import { createHealthCheckRoutes } from './health-checks/routes.js';

const CREATED = 201;
const SOURCE = {
  name: 'source',
  vpcId: 'vpc-1',
  subnets: ['1', '2'].map((zone) => ({
    subnetId: `subnet-${zone}`,
    availabilityZoneId: `use1-az${zone}`,
    securityGroupIds: ['sg-1'],
  })),
};

function post(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

// The console reads the answer to a creation as JSON. Without one it reported a failure.
describe('answers to a creation', () => {
  it('should send the new key-signing key', async () => {
    // Arrange
    const keySigningKey = { name: 'signing' };
    const createKey = vi.fn().mockResolvedValue(keySigningKey);
    const routes = createDnssecRoutes({ createKey } as unknown as Parameters<
      typeof createDnssecRoutes
    >[0]);

    // Act
    const response = await routes.request(
      '/hosted-zones/Z1/key-signing-keys',
      post({ name: 'signing', isActive: true, kmsKey: { newAlias: 'signing' } }),
    );

    // Assert
    expect(response.status).toBe(CREATED);
    expect(await response.json()).toEqual({ keySigningKey });
  });

  it('should send the new health check source', async () => {
    // Arrange
    const healthCheckSource = { id: 'source-1' };
    const createSource = vi.fn().mockResolvedValue(healthCheckSource);
    const [healthChecks, statuses] = [{}, {}] as unknown as Parameters<
      typeof createHealthCheckRoutes
    >;
    const routes = createHealthCheckRoutes(healthChecks, statuses, {
      createSource,
    } as unknown as Parameters<typeof createHealthCheckRoutes>[2]);

    // Act
    const response = await routes.request('/health-check-sources', post(SOURCE));

    // Assert
    expect(response.status).toBe(CREATED);
    expect(await response.json()).toEqual({ healthCheckSource });
  });
});
