import { capacityApiPaths } from './capacity-api';
import type { CapacityProvider } from './capacity-types';

const API_BASE = '/api';

export const PROVIDER_ID = 'lc_gpu-abcdefghij';
export const PROVIDER_ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/${PROVIDER_ID}`;
export const OPERATOR_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-operator';

export const CAPACITY_API = {
  providers: API_BASE + capacityApiPaths.providers,
  provider: API_BASE + capacityApiPaths.provider(PROVIDER_ID),
  agentVersions: API_BASE + capacityApiPaths.agentVersions(PROVIDER_ID),
  instanceTypes: `${API_BASE}/ec2/instance-types`,
};

export const INSTANCE_TYPES = {
  instanceTypes: [
    { instanceType: 'm5.large', architecture: 'x86_64', vcpus: 2, memoryGiB: 8 },
    { instanceType: 'm7g.large', architecture: 'arm64', vcpus: 2, memoryGiB: 8 },
  ],
};

export function createProvider(overrides: Partial<CapacityProvider> = {}): CapacityProvider {
  return {
    id: PROVIDER_ID,
    arn: PROVIDER_ARN,
    name: 'lc_gpu',
    status: 'READY',
    updatedAt: '2026-12-21T10:00:00.000Z',
    description: 'For the shop',
    statusReason: null,
    createdAt: '2026-12-20T10:00:00.000Z',
    operatorRoleArn: OPERATOR_ROLE_ARN,
    operatingSystem: 'LINUX_X86_64',
    instanceTypes: ['m5.*'],
    subnetIds: ['subnet-0a'],
    securityGroupIds: ['sg-0a'],
    rootVolumeFreeSpaceGiB: 30,
    volumes: [{ name: 'data', sizeGiB: 20, volumeType: 'gp3' }],
    idleInstanceTimeoutSeconds: 600,
    maxLifetimeSeconds: null,
    otherSettings: ['monitoring'],
    ...overrides,
  };
}
