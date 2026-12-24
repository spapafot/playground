import {
  AcceptVpcEndpointConnectionsCommand,
  CreateVpcEndpointServiceConfigurationCommand,
  DeleteVpcEndpointServiceConfigurationsCommand,
  DescribeVpcEndpointConnectionsCommand,
  DescribeVpcEndpointServiceConfigurationsCommand,
  EC2Client,
  ModifyVpcEndpointServiceConfigurationCommand,
  RejectVpcEndpointConnectionsCommand,
  type ServiceConfiguration,
  StartVpcEndpointServicePrivateDnsVerificationCommand,
} from '@aws-sdk/client-ec2';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
  type LoadBalancer,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createEndpointServicesRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const elbMock = mockClient(ElasticLoadBalancingV2Client);

const SERVICE_ID = 'vpce-svc-0abc';
const ENDPOINT_ID = 'vpce-0abc';
const NLB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/net/app/1';
const NLB_V6_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/net/app6/2';
const GWLB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/gwy/fw/3';
const ALB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web/4';

const LOAD_BALANCERS: LoadBalancer[] = [
  {
    LoadBalancerArn: NLB_ARN,
    LoadBalancerName: 'app',
    Type: 'network',
    State: { Code: 'active' },
    VpcId: 'vpc-0abc',
    IpAddressType: 'ipv4',
    AvailabilityZones: [{ ZoneName: 'us-east-1b' }, { ZoneName: 'us-east-1a' }],
  },
  {
    LoadBalancerArn: NLB_V6_ARN,
    LoadBalancerName: 'app6',
    Type: 'network',
    IpAddressType: 'dualstack',
  },
  { LoadBalancerArn: GWLB_ARN, LoadBalancerName: 'fw', Type: 'gateway', IpAddressType: 'ipv4' },
  { LoadBalancerArn: ALB_ARN, LoadBalancerName: 'web', Type: 'application' },
];

function service(overrides: Partial<ServiceConfiguration> = {}): ServiceConfiguration {
  return {
    ServiceId: SERVICE_ID,
    ServiceName: `com.amazonaws.vpce.us-east-1.${SERVICE_ID}`,
    ServiceType: [{ ServiceType: 'Interface' }],
    ServiceState: 'Available',
    AvailabilityZones: ['us-east-1a'],
    AcceptanceRequired: true,
    NetworkLoadBalancerArns: [NLB_ARN],
    GatewayLoadBalancerArns: [],
    SupportedIpAddressTypes: ['ipv4'],
    Tags: [{ Key: 'Name', Value: 'orders' }],
    ...overrides,
  };
}

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createEndpointServicesRoutes(createTestContext()), path, method, body);
}

function givenServices(...services: ServiceConfiguration[]): void {
  ec2Mock
    .on(DescribeVpcEndpointServiceConfigurationsCommand)
    .resolves({ ServiceConfigurations: services });
}

function lastInput<Command>(command: Parameters<typeof ec2Mock.commandCalls>[0]): Command {
  return ec2Mock.commandCalls(command).at(-1)?.args[0].input as Command;
}

beforeEach(() => {
  ec2Mock.reset();
  elbMock.reset();
  elbMock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: LOAD_BALANCERS });
});

describe('/api/vpc/endpoint-services', () => {
  it('should list the services with the record that proves the private DNS name', async () => {
    // Arrange
    givenServices(
      service({
        PrivateDnsName: 'orders.example.com',
        PrivateDnsNameConfiguration: {
          State: 'pendingVerification',
          Type: 'TXT',
          Name: '_abc',
          Value: 'vpce:123',
        },
      }),
    );

    // Act
    const response = await call('/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        endpointServices: [
          {
            serviceId: SERVICE_ID,
            name: 'orders',
            serviceName: `com.amazonaws.vpce.us-east-1.${SERVICE_ID}`,
            serviceType: 'Interface',
            state: 'Available',
            availabilityZones: ['us-east-1a'],
            acceptanceRequired: true,
            loadBalancerArns: [NLB_ARN],
            supportedIpAddressTypes: ['ipv4'],
            privateDnsName: 'orders.example.com',
            privateDnsVerification: {
              state: 'pendingVerification',
              type: 'TXT',
              name: '_abc',
              value: 'vpce:123',
            },
            tags: [{ key: 'Name', value: 'orders' }],
          },
        ],
      },
    });
  });

  it('should answer 404 for a service that does not exist', async () => {
    // Arrange
    givenServices();

    // Act
    const response = await call(`/${SERVICE_ID}`);

    // Assert
    expect(response.status).toBe(404);
  });

  describe('load balancers', () => {
    it('should list the network and gateway ones with the service that uses them', async () => {
      // Arrange
      givenServices(service());

      // Act
      const response = await call('/load-balancers');

      // Assert
      expect(response.body).toEqual({
        loadBalancers: [
          {
            loadBalancerArn: NLB_ARN,
            name: 'app',
            type: 'network',
            state: 'active',
            vpcId: 'vpc-0abc',
            ipAddressType: 'ipv4',
            availabilityZones: ['us-east-1a', 'us-east-1b'],
            endpointServiceId: SERVICE_ID,
          },
          expect.objectContaining({ loadBalancerArn: NLB_V6_ARN, endpointServiceId: null }),
          expect.objectContaining({ loadBalancerArn: GWLB_ARN, type: 'gateway' }),
        ],
      });
    });
  });

  describe('create', () => {
    beforeEach(() => {
      givenServices();
      ec2Mock
        .on(CreateVpcEndpointServiceConfigurationCommand)
        .resolves({ ServiceConfiguration: service() });
    });

    it('should create a service on Network Load Balancers', async () => {
      // Act
      const response = await call('/', 'POST', {
        name: 'orders',
        loadBalancerArns: [NLB_V6_ARN],
        privateDnsName: 'orders.example.com',
        supportedIpAddressTypes: ['ipv4', 'ipv6'],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(lastInput(CreateVpcEndpointServiceConfigurationCommand)).toEqual({
        NetworkLoadBalancerArns: [NLB_V6_ARN],
        GatewayLoadBalancerArns: undefined,
        AcceptanceRequired: true,
        PrivateDnsName: 'orders.example.com',
        SupportedIpAddressTypes: ['ipv4', 'ipv6'],
        TagSpecifications: [
          { ResourceType: 'vpc-endpoint-service', Tags: [{ Key: 'Name', Value: 'orders' }] },
        ],
      });
    });

    it('should create a service on Gateway Load Balancers', async () => {
      // Act
      const response = await call('/', 'POST', {
        loadBalancerArns: [GWLB_ARN],
        acceptanceRequired: false,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(lastInput(CreateVpcEndpointServiceConfigurationCommand)).toMatchObject({
        GatewayLoadBalancerArns: [GWLB_ARN],
        AcceptanceRequired: false,
      });
    });

    it.each([
      ['a load balancer that does not exist', { loadBalancerArns: [`${NLB_ARN}9`] }, 404],
      ['an Application Load Balancer', { loadBalancerArns: [ALB_ARN] }, 404],
      ['both types', { loadBalancerArns: [NLB_ARN, GWLB_ARN] }, 400],
      [
        'IPv6 without a dualstack load balancer',
        { loadBalancerArns: [NLB_ARN], supportedIpAddressTypes: ['ipv6'] },
        400,
      ],
      [
        'a private DNS name for a gateway service',
        { loadBalancerArns: [GWLB_ARN], privateDnsName: 'fw.example.com' },
        409,
      ],
      ['no load balancer', { loadBalancerArns: [] }, 400],
    ])('should refuse %s', async (_case, body, status) => {
      // Act
      const response = await call('/', 'POST', body);

      // Assert
      expect(response.status).toBe(status);
      expect(ec2Mock.commandCalls(CreateVpcEndpointServiceConfigurationCommand)).toHaveLength(0);
    });

    it('should name the service that uses the load balancer already', async () => {
      // Arrange
      givenServices(service());

      // Act
      const response = await call('/', 'POST', { loadBalancerArns: [NLB_ARN] });

      // Assert
      expect(response).toEqual({
        status: 409,
        body: {
          error: {
            code: 'LoadBalancerInUse',
            message: `The load balancer 'app' is used by the endpoint service '${SERVICE_ID}'.`,
          },
        },
      });
    });
  });

  describe('modify', () => {
    beforeEach(() => {
      ec2Mock.on(ModifyVpcEndpointServiceConfigurationCommand).resolves({ Return: true });
    });

    it('should send what to add and what to remove', async () => {
      // Arrange
      givenServices(service());

      // Act
      const response = await call(`/${SERVICE_ID}`, 'PATCH', {
        loadBalancerArns: { add: [NLB_V6_ARN], remove: [NLB_ARN] },
        supportedIpAddressTypes: { add: ['ipv6'], remove: ['ipv4'] },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lastInput(ModifyVpcEndpointServiceConfigurationCommand)).toEqual({
        ServiceId: SERVICE_ID,
        AddNetworkLoadBalancerArns: [NLB_V6_ARN],
        RemoveNetworkLoadBalancerArns: [NLB_ARN],
        AddSupportedIpAddressTypes: ['ipv6'],
        RemoveSupportedIpAddressTypes: ['ipv4'],
      });
    });

    it('should keep a load balancer that the edit does not name, also a deleted one', async () => {
      // Arrange
      const deletedArn = `${NLB_ARN}9`;
      givenServices(service({ NetworkLoadBalancerArns: [deletedArn] }));

      // Act
      const response = await call(`/${SERVICE_ID}`, 'PATCH', {
        loadBalancerArns: { add: [NLB_ARN], remove: [] },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lastInput(ModifyVpcEndpointServiceConfigurationCommand)).toEqual({
        ServiceId: SERVICE_ID,
        AddNetworkLoadBalancerArns: [NLB_ARN],
      });
    });

    it('should remove the private DNS name for null', async () => {
      // Arrange
      givenServices(service({ PrivateDnsName: 'orders.example.com' }));

      // Act
      await call(`/${SERVICE_ID}`, 'PATCH', { privateDnsName: null });

      // Assert
      expect(lastInput(ModifyVpcEndpointServiceConfigurationCommand)).toEqual({
        ServiceId: SERVICE_ID,
        RemovePrivateDnsName: true,
      });
    });

    it('should refuse a gateway load balancer for a service on network ones', async () => {
      // Arrange
      givenServices(service());

      // Act
      const response = await call(`/${SERVICE_ID}`, 'PATCH', {
        loadBalancerArns: { add: [GWLB_ARN], remove: [] },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(ModifyVpcEndpointServiceConfigurationCommand)).toHaveLength(0);
    });

    it.each([
      ['load balancer', { loadBalancerArns: { add: [], remove: [NLB_ARN] } }],
      ['address type', { supportedIpAddressTypes: { add: [], remove: ['ipv4'] } }],
    ])('should refuse to remove the last %s', async (_setting, change) => {
      // Arrange
      givenServices(service());

      // Act
      const response = await call(`/${SERVICE_ID}`, 'PATCH', change);

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(ModifyVpcEndpointServiceConfigurationCommand)).toHaveLength(0);
    });

    it('should refuse to exchange network load balancers for gateway ones', async () => {
      // Arrange
      givenServices(service());

      // Act
      const response = await call(`/${SERVICE_ID}`, 'PATCH', {
        loadBalancerArns: { add: [GWLB_ARN], remove: [NLB_ARN] },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.commandCalls(ModifyVpcEndpointServiceConfigurationCommand)).toHaveLength(0);
    });
  });

  it('should start the verification of the private DNS name', async () => {
    // Arrange
    ec2Mock
      .on(StartVpcEndpointServicePrivateDnsVerificationCommand)
      .resolves({ ReturnValue: true });

    // Act
    const response = await call(`/${SERVICE_ID}/private-dns-verification`, 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(lastInput(StartVpcEndpointServicePrivateDnsVerificationCommand)).toEqual({
      ServiceId: SERVICE_ID,
    });
  });

  describe('connections', () => {
    it('should list the endpoints that connect to the service', async () => {
      // Arrange
      ec2Mock.on(DescribeVpcEndpointConnectionsCommand).resolves({
        VpcEndpointConnections: [
          {
            ServiceId: SERVICE_ID,
            VpcEndpointId: ENDPOINT_ID,
            VpcEndpointOwner: '000000000000',
            VpcEndpointState: 'pendingAcceptance' as never,
            IpAddressType: 'ipv4',
            CreationTimestamp: new Date('2026-01-02T03:04:05Z'),
          },
        ],
      });

      // Act
      const response = await call(`/${SERVICE_ID}/connections`);

      // Assert
      expect(response.body).toEqual({
        endpointConnections: [
          {
            endpointId: ENDPOINT_ID,
            ownerId: '000000000000',
            state: 'pendingAcceptance',
            ipAddressType: 'ipv4',
            createdAt: '2026-01-02T03:04:05.000Z',
          },
        ],
      });
      expect(lastInput(DescribeVpcEndpointConnectionsCommand)).toMatchObject({
        Filters: [{ Name: 'service-id', Values: [SERVICE_ID] }],
      });
    });

    it.each([
      ['accept', AcceptVpcEndpointConnectionsCommand],
      ['reject', RejectVpcEndpointConnectionsCommand],
    ] as const)('should %s a request', async (answer, command) => {
      // Arrange
      ec2Mock.on(command).resolves({ Unsuccessful: [] });

      // Act
      const response = await call(`/${SERVICE_ID}/connections/${ENDPOINT_ID}`, 'PUT', { answer });

      // Assert
      expect(response.status).toBe(204);
      expect(lastInput(command)).toEqual({
        ServiceId: SERVICE_ID,
        VpcEndpointIds: [ENDPOINT_ID],
      });
    });

    it('should report a request that was answered already', async () => {
      // Arrange
      ec2Mock.on(AcceptVpcEndpointConnectionsCommand).resolves({
        Unsuccessful: [{ Error: { Code: 'IncorrectState', Message: 'is in state available' } }],
      });

      // Act
      const response = await call(`/${SERVICE_ID}/connections/${ENDPOINT_ID}`, 'PUT', {
        answer: 'accept',
      });

      // Assert
      expect(response).toEqual({
        status: 409,
        body: { error: { code: 'IncorrectState', message: 'is in state available' } },
      });
    });
  });

  describe('delete', () => {
    it('should delete the service', async () => {
      // Arrange
      ec2Mock.on(DeleteVpcEndpointServiceConfigurationsCommand).resolves({ Unsuccessful: [] });

      // Act
      const response = await call(`/${SERVICE_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
    });

    it('should say what to do about the connections that are left', async () => {
      // Arrange
      ec2Mock.on(DeleteVpcEndpointServiceConfigurationsCommand).resolves({
        Unsuccessful: [{ Error: { Code: 'ExistingVpcEndpointConnections', Message: 'Reject' } }],
      });

      // Act
      const response = await call(`/${SERVICE_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        error: { message: expect.stringContaining('delete the endpoints of the accepted ones') },
      });
    });
  });
});
