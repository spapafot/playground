import {
  CreateEgressOnlyInternetGatewayCommand,
  DeleteEgressOnlyInternetGatewayCommand,
  DescribeEgressOnlyInternetGatewaysCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createEgressOnlyGatewaysRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const GATEWAY_ID = 'eigw-0abc';
const VPC_ID = 'vpc-0abc';
const GATEWAY = {
  EgressOnlyInternetGatewayId: GATEWAY_ID,
  Attachments: [{ State: 'attached' as const, VpcId: VPC_ID }],
  Tags: [{ Key: 'Name', Value: 'ipv6-out' }],
};

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createEgressOnlyGatewaysRoutes(createTestContext()), path, method, body);
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/egress-only-internet-gateways', () => {
  it('should list every page of gateways with their VPC', async () => {
    // Arrange
    ec2Mock
      .on(DescribeEgressOnlyInternetGatewaysCommand)
      .resolvesOnce({ EgressOnlyInternetGateways: [GATEWAY], NextToken: 'next' })
      .resolvesOnce({ EgressOnlyInternetGateways: [{ EgressOnlyInternetGatewayId: 'eigw-0d' }] });

    // Act
    const response = await call('/');

    // Assert
    expect(response.body).toEqual({
      egressOnlyInternetGateways: [
        {
          egressOnlyInternetGatewayId: GATEWAY_ID,
          name: 'ipv6-out',
          state: 'attached',
          vpcId: VPC_ID,
          tags: [{ key: 'Name', value: 'ipv6-out' }],
        },
        {
          egressOnlyInternetGatewayId: 'eigw-0d',
          name: null,
          state: null,
          vpcId: null,
          tags: [],
        },
      ],
    });
  });

  it('should create a gateway in the VPC with its name', async () => {
    // Arrange
    ec2Mock
      .on(CreateEgressOnlyInternetGatewayCommand)
      .resolves({ EgressOnlyInternetGateway: GATEWAY });

    // Act
    const response = await call('/', 'POST', { name: 'ipv6-out', vpcId: VPC_ID });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateEgressOnlyInternetGatewayCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
      TagSpecifications: [
        {
          ResourceType: 'egress-only-internet-gateway',
          Tags: [{ Key: 'Name', Value: 'ipv6-out' }],
        },
      ],
    });
  });

  it.each(['GET', 'DELETE'])(
    'should answer %s with 404 when the emulator returns an empty list',
    async (method) => {
      // Arrange
      ec2Mock
        .on(DescribeEgressOnlyInternetGatewaysCommand)
        .resolves({ EgressOnlyInternetGateways: [] });

      // Act
      const response = await call(`/${GATEWAY_ID}`, method);

      // Assert
      expect(response.status).toBe(404);
      expect(ec2Mock.commandCalls(DeleteEgressOnlyInternetGatewayCommand)).toHaveLength(0);
    },
  );

  it('should delete a gateway', async () => {
    // Arrange
    ec2Mock
      .on(DescribeEgressOnlyInternetGatewaysCommand)
      .resolves({ EgressOnlyInternetGateways: [GATEWAY] });
    ec2Mock.on(DeleteEgressOnlyInternetGatewayCommand).resolves({ ReturnCode: true });

    // Act
    const response = await call(`/${GATEWAY_ID}`, 'DELETE');

    // Assert
    expect(response).toEqual({ status: 204, body: null });
  });
});
