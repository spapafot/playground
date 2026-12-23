import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SERVICE_DISCOVERY,
  fromServiceDiscovery,
  hasServiceDiscoveryErrors,
  resolveServiceDiscovery,
  toContainerPorts,
  toServiceDiscoveryInput,
  validateServiceDiscovery,
  type ServiceDiscoverySource,
  type StoredServiceDiscovery,
} from './service-discovery-model';

const SOURCE: ServiceDiscoverySource = {
  serviceName: 'web',
  vpcId: 'vpc-1',
  containerPorts: ['web:80', 'web:81'],
  namespaces: [
    { id: 'ns-1', arn: 'arn:ns-1', name: 'shop.local', type: 'DNS_PRIVATE' },
    { id: 'ns-2', arn: 'arn:ns-2', name: 'shop', type: 'HTTP' },
  ],
  discoveryServices: [
    {
      id: 'srv-a',
      arn: 'arn:srv-a',
      name: 'web',
      namespaceName: 'shop.local',
      recordTypes: ['A'],
      ttlSeconds: 15,
    },
    {
      id: 'srv-srv',
      arn: 'arn:srv-srv',
      name: 'api',
      namespaceName: 'shop.local',
      recordTypes: ['SRV'],
      ttlSeconds: 15,
    },
  ],
};

function resolve(changes: Partial<StoredServiceDiscovery>, source = SOURCE) {
  return resolveServiceDiscovery(
    { ...DEFAULT_SERVICE_DISCOVERY, enabled: true, namespace: 'shop.local', ...changes },
    source,
  );
}

describe('service discovery model', () => {
  it('should send nothing while it is turned off', () => {
    const values = resolve({ enabled: false, namespace: '' });

    expect(validateServiceDiscovery(values, SOURCE)).toEqual({});
    expect(toServiceDiscoveryInput(values, SOURCE)).toBeUndefined();
  });

  it('should take the name of the service until another is typed', () => {
    expect(toServiceDiscoveryInput(resolve({}), SOURCE)).toEqual({
      service: {
        type: 'new',
        name: 'web',
        namespace: 'shop.local',
        vpcId: 'vpc-1',
        recordType: 'A',
        ttlSeconds: 15,
      },
      container: undefined,
    });
    expect(resolve({ name: 'orders' }).name).toBe('orders');
  });

  it('should send the first container port with a new SRV record', () => {
    expect(toServiceDiscoveryInput(resolve({ recordType: 'SRV' }), SOURCE)?.container).toEqual({
      name: 'web',
      port: 80,
    });
  });

  it.each([
    ['a port for an existing SRV record', 'srv-srv', { name: 'web', port: 80 }],
    ['no port for an existing A record', 'srv-a', undefined],
  ])('should send %s', (_label, existingId, container) => {
    expect(toServiceDiscoveryInput(resolve({ mode: 'existing', existingId }), SOURCE)).toEqual({
      service: { type: 'existing', id: existingId },
      container,
    });
  });

  it.each([
    ['no namespace', { namespace: ' ' }, 'namespace'],
    ['a namespace that answers API calls only', { namespace: 'shop' }, 'namespace'],
    ['a new namespace with a space', { namespace: 'my shop' }, 'namespace'],
    ['no name', { name: '' }, 'name'],
    ['a name that ends with a hyphen', { name: 'web-' }, 'name'],
    ['a TTL that is no number', { ttl: 'soon' }, 'ttl'],
    ['no TTL', { ttl: '' }, 'ttl'],
    ['no existing service', { mode: 'existing' as const }, 'existingId'],
    [
      'a port the task definition lacks',
      { recordType: 'SRV' as const, containerPort: 'web:9' },
      'containerPort',
    ],
  ])('should refuse %s', (_label, changes, field) => {
    const errors = validateServiceDiscovery(resolve(changes), SOURCE);

    expect(hasServiceDiscoveryErrors(errors)).toBe(true);
    expect(errors).toHaveProperty(field, expect.any(String));
  });

  it('should need the VPC for a new namespace only', () => {
    const source = { ...SOURCE, vpcId: null };

    expect(validateServiceDiscovery(resolve({}), source).namespace).toBeUndefined();
    expect(validateServiceDiscovery(resolve({ namespace: 'new.local' }), source).namespace).toEqual(
      expect.any(String),
    );
  });

  it('should start an update with the registry the service has', () => {
    expect(
      fromServiceDiscovery({ serviceId: 'srv-srv', containerName: 'web', containerPort: 81 }),
    ).toMatchObject({
      enabled: true,
      mode: 'existing',
      existingId: 'srv-srv',
      containerPort: 'web:81',
    });
    expect(fromServiceDiscovery(null)).toBe(DEFAULT_SERVICE_DISCOVERY);
  });

  it('should list the ports of every container', () => {
    expect(
      toContainerPorts([
        { name: 'web', portMappings: [{ containerPort: 80 }, { containerPort: 81 }] },
        { name: 'log' },
      ]),
    ).toEqual(['web:80', 'web:81']);
  });
});
