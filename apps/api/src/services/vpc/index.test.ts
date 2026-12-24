import { DescribeVpcsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import type { BaseClientConfig, ClientFactory } from '../../emulator/client-factory.js';
import type { ServiceContext } from '../service-module.js';
import { vpcModule } from './index.js';
import { VPC_AREAS } from './routes.js';

const ec2Mock = mockClient(EC2Client);

/** A factory whose clients need no emulator session; aws-sdk-client-mock answers instead. */
function createStubContext(): { context: ServiceContext; providerKeys: string[] } {
  const providerKeys: string[] = [];
  const clients = {
    provider: <Client>(key: string, create: (baseConfig: BaseClientConfig) => Client) => {
      providerKeys.push(key);
      const client = create({ region: 'us-east-1' } as BaseClientConfig);
      return () => client;
    },
  };
  return {
    context: { clients: clients as unknown as ClientFactory, config: loadConfig() },
    providerKeys,
  };
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('vpcModule', () => {
  it('should build its own clients under keys no other module uses', () => {
    // Arrange
    const { context, providerKeys } = createStubContext();

    // Act
    vpcModule.create(context);

    // Assert
    expect(providerKeys).toEqual(['vpc', 'vpc-iam', 'vpc-elbv2']);
  });

  it('should count the VPCs across every page', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcsCommand)
      .resolvesOnce({ Vpcs: [{ VpcId: 'vpc-1' }, { VpcId: 'vpc-2' }], NextToken: 'page-2' })
      .resolvesOnce({ Vpcs: [{ VpcId: 'vpc-3' }] });
    const instance = vpcModule.create(createStubContext().context);

    // Act
    const count = await instance.countResources();

    // Assert
    expect(count).toBe(3);
  });

  it('should mount the dashboard area under /dashboard', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    const instance = vpcModule.create(createStubContext().context);

    // Act
    const response = await instance.routes.request('/dashboard');

    // Assert
    expect(response.status).toBe(200);
    expect(VPC_AREAS).toEqual([
      'dashboard',
      'vpcs',
      'encryption-controls',
      'vpc-workflows',
      'subnets',
      'route-tables',
      'internet-gateways',
      'egress-only-internet-gateways',
      'dhcp-option-sets',
      'managed-prefix-lists',
      'nat-gateways',
      'peering-connections',
      'route-servers',
      'network-acls',
      'endpoints',
      'endpoint-services',
      'customer-gateways',
      'virtual-private-gateways',
      'vpn-connections',
      'client-vpn-endpoints',
      'transit-gateways',
      'transit-gateway-attachments',
      'transit-gateway-route-tables',
      'traffic-mirror-sessions',
      'traffic-mirror-targets',
      'traffic-mirror-filters',
      'flow-logs',
      'service-roles',
      'names',
    ]);
  });
});
