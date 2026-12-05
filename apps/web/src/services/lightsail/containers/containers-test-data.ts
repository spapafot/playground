// Fixtures for the containers area's page tests, shaped like the emulator's answers (probe of
// 2026-11-21).
import { catalogRoutes } from '../lightsail-test-data';
import type { ContainerPower } from '../lightsail-types';
import type { ContainerDeployment, ContainerServiceDetail } from './containers-types';

export const SERVICE_NAME = 'lc-ls-cs-web';
export const CONTAINER_SERVICES_API = '/api/lightsail/container-services';

/** The API path of a container service or one of its sub-resources. */
export function containerServiceApi(name: string = SERVICE_NAME, suffix = ''): string {
  return `${CONTAINER_SERVICES_API}/${encodeURIComponent(name)}${suffix}`;
}

export const testPowers: ContainerPower[] = [
  { powerId: 'nano-1', name: 'nano', price: 7, cpuCount: 0.25, ramSizeInGb: 0.5, isActive: true },
  { powerId: 'micro-1', name: 'micro', price: 10, cpuCount: 0.25, ramSizeInGb: 1, isActive: true },
  { powerId: 'small-1', name: 'small', price: 15, cpuCount: 0.5, ramSizeInGb: 1, isActive: true },
  { powerId: 'medium-1', name: 'medium', price: 40, cpuCount: 1, ramSizeInGb: 2, isActive: true },
  { powerId: 'large-1', name: 'large', price: 80, cpuCount: 2, ramSizeInGb: 4, isActive: true },
  { powerId: 'xlarge-1', name: 'xlarge', price: 160, cpuCount: 4, ramSizeInGb: 8, isActive: true },
];

export function testDeployment(overrides: Partial<ContainerDeployment> = {}): ContainerDeployment {
  return {
    version: 1,
    state: 'ACTIVE',
    containers: [
      {
        containerName: 'web',
        image: 'nginx:latest',
        command: ['nginx', '-g', 'daemon off;'],
        environment: [{ key: 'MODE', value: 'prod' }],
        ports: [
          { port: 80, protocol: 'HTTP' },
          { port: 443, protocol: 'HTTPS' },
        ],
      },
    ],
    publicEndpoint: {
      containerName: 'web',
      containerPort: 80,
      healthCheck: {
        path: '/health',
        successCodes: '200-299',
        healthyThreshold: 3,
        unhealthyThreshold: 2,
        timeoutSeconds: 2,
        intervalSeconds: 5,
      },
    },
    createdAt: '2026-11-21T13:53:06.343Z',
    ...overrides,
  };
}

export function testContainerService(
  overrides: Partial<ContainerServiceDetail> = {},
): ContainerServiceDetail {
  const name = overrides.name ?? SERVICE_NAME;
  return {
    name,
    arn: 'arn:aws:lightsail:us-east-1:000000000000:ContainerService/11111111-2222-3333-4444-555555555555',
    createdAt: '2026-11-21T13:53:06.343Z',
    location: { regionName: 'us-east-1', availabilityZone: 'all' },
    power: 'micro',
    powerId: 'micro-1',
    scale: 1,
    state: 'RUNNING',
    stateDetail: null,
    isDisabled: false,
    url: `https://127.0.0.1:9297/lightsail-container-service/us-east-1/${name}/abc123`,
    publicDomainNames: [],
    currentDeploymentVersion: 1,
    tags: [],
    privateDomainName: `${name}.service.local`,
    principalArn: `arn:aws:iam::000000000000:role/amazon/lightsail/us-east-1/containers/${name}/abc123`,
    currentDeployment: testDeployment(),
    nextDeployment: null,
    ...overrides,
  };
}

/** The catalog routes the container pages read: the Region and the powers. */
export const containerCatalogRoutes = {
  ...catalogRoutes,
  '/api/lightsail/catalog/container-powers': { body: { powers: testPowers } },
};
