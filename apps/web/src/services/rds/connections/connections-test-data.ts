import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

import type {
  Integration,
  Proxy,
  ProxyEndpoint,
  ProxyTarget,
  ProxyTargetGroup,
  Secret,
} from './connections-types';

export { createCluster, createInstance } from '../databases/databases-test-data';

const ACCOUNT = '000000000000';
export const VPC_ID = 'vpc-00000000000000001';
export const SUBNET_A = 'subnet-00000000000000007';
export const SUBNET_B = 'subnet-00000000000000009';
export const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-proxy-role`;
export const TARGET_ARN = `arn:aws:redshift-serverless:us-east-1:${ACCOUNT}:namespace/0000-1111-2222`;

export const API = {
  clusters: '/api/rds/db-clusters',
  instances: '/api/rds/db-instances',
  queryEditorSecrets: '/api/rds/query-editor/secrets',
  credentials: '/api/rds/query-editor/credentials',
  statements: '/api/rds/query-editor/statements',
  proxies: '/api/rds/proxies',
  proxySecrets: '/api/rds/proxies/options/secrets',
  proxyRoles: '/api/rds/proxies/options/service-roles',
  integrations: '/api/rds/integrations',
  kmsKeys: '/api/rds/export/kms-keys',
};

export function createSecret(name: string, overrides: Partial<Secret> = {}): Secret {
  return {
    arn: `arn:aws:secretsmanager:us-east-1:${ACCOUNT}:secret:${name}-AbCdEf`,
    name,
    description: null,
    owningService: null,
    primaryResourceArn: null,
    createdAt: '2026-11-21T08:00:00.000Z',
    ...overrides,
  };
}

export function createProxy(name: string, overrides: Partial<Proxy> = {}): Proxy {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:${ACCOUNT}:db-proxy:${name}`,
    status: 'available',
    engineFamily: 'POSTGRESQL',
    endpoint: { address: '127.0.0.1', port: 9318 },
    vpcId: VPC_ID,
    subnetIds: [SUBNET_A, SUBNET_B],
    securityGroupIds: [],
    roleArn: ROLE_ARN,
    requireTls: true,
    idleClientTimeout: 1800,
    debugLogging: false,
    auth: [
      {
        secretArn: createSecret('lc-pg-secret').arn,
        authScheme: 'SECRETS',
        iamAuth: 'DISABLED',
        clientPasswordAuthType: 'POSTGRES_SCRAM_SHA_256',
        description: null,
      },
    ],
    createdAt: '2026-11-21T08:00:00.000Z',
    updatedAt: '2026-11-21T08:00:00.000Z',
    ...overrides,
  };
}

export function createTargetGroup(overrides: Partial<ProxyTargetGroup> = {}): ProxyTargetGroup {
  return {
    name: 'default',
    arn: `arn:aws:rds:us-east-1:${ACCOUNT}:target-group:lc-proxy`,
    status: 'available',
    isDefault: true,
    maxConnectionsPercent: 100,
    maxIdleConnectionsPercent: 50,
    connectionBorrowTimeout: 120,
    initQuery: null,
    sessionPinningFilters: [],
    createdAt: '2026-11-21T08:00:00.000Z',
    updatedAt: '2026-11-21T08:00:00.000Z',
    ...overrides,
  };
}

export function createTarget(overrides: Partial<ProxyTarget> = {}): ProxyTarget {
  return {
    targetArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db:lc-pg`,
    rdsResourceId: 'lc-pg',
    trackedClusterId: null,
    type: 'RDS_INSTANCE',
    role: 'READ_WRITE',
    endpoint: { address: '127.0.0.1', port: 9300 },
    state: 'AVAILABLE',
    reason: null,
    description: null,
    ...overrides,
  };
}

export function createProxyEndpoint(
  name: string,
  overrides: Partial<ProxyEndpoint> = {},
): ProxyEndpoint {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:${ACCOUNT}:db-proxy-endpoint:${name}`,
    proxyName: 'lc-proxy',
    status: 'available',
    targetRole: 'READ_ONLY',
    isDefault: false,
    endpoint: { address: '127.0.0.1', port: 9319 },
    vpcId: VPC_ID,
    subnetIds: [SUBNET_A, SUBNET_B],
    securityGroupIds: ['sg-a'],
    createdAt: '2026-11-21T08:00:00.000Z',
    ...overrides,
  };
}

export function createIntegration(name: string, overrides: Partial<Integration> = {}): Integration {
  return {
    name,
    arn: `arn:aws:rds:us-east-1:${ACCOUNT}:integration:0f1e2d3c-${name}`,
    status: 'active',
    description: null,
    sourceArn: `arn:aws:rds:us-east-1:${ACCOUNT}:cluster:lc-apg`,
    targetArn: TARGET_ARN,
    createdAt: '2026-11-21T08:59:35.000Z',
    dataFilter: null,
    kmsKeyId: null,
    encryptionContext: {},
    errors: [],
    tags: [],
    ...overrides,
  };
}

/** The EC2 lookups the proxy form reads. */
export const networkRoutes = {
  '/api/ec2/network/vpcs': {
    body: {
      vpcs: [
        {
          vpcId: VPC_ID,
          name: null,
          cidrBlock: '172.31.0.0/16',
          isDefault: true,
          state: 'available',
        },
      ],
    },
  },
  [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: {
    body: {
      subnets: [SUBNET_A, SUBNET_B].map((subnetId, index) => ({
        subnetId,
        name: null,
        vpcId: VPC_ID,
        availabilityZone: index === 0 ? 'us-east-1a' : 'us-east-1b',
        availabilityZoneId: `use1-az${index + 1}`,
        cidrBlock: `172.31.${index * 16}.0/20`,
        availableIpAddressCount: 4091,
        defaultForAz: true,
        mapPublicIpOnLaunch: true,
        state: 'available',
      })),
    },
  },
};

/** Opens a Cloudscape select by its accessible name (its form field label) and answers its list. */
export async function openSelect(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name }));
  return within(screen.getByRole('listbox'));
}
