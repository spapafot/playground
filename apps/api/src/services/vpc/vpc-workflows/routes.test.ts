import {
  AllocateAddressCommand,
  AssociateRouteTableCommand,
  AttachInternetGatewayCommand,
  CreateEgressOnlyInternetGatewayCommand,
  CreateInternetGatewayCommand,
  CreateNatGatewayCommand,
  CreateRouteCommand,
  CreateRouteTableCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  CreateVpcEncryptionControlCommand,
  CreateVpcEndpointCommand,
  DescribeNatGatewaysCommand,
  DescribeRouteTablesCommand,
  DescribeVpcsCommand,
  EC2Client,
  EC2ServiceException,
  ModifyVpcAttributeCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createVpcWorkflowsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0new';

interface WorkflowBody {
  workflow: {
    vpcId: string | null;
    status: string;
    steps: Array<{ label: string; resourceId?: string; status: string; error?: string }>;
  };
}

function emulatorError(name: string, message: string) {
  return new EC2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

function workflowBody(overrides: Record<string, unknown> = {}) {
  return {
    namePrefix: 'lc-vpc-a-project',
    cidrBlock: '10.200.0.0/16',
    tenancy: 'default',
    encryptionControl: 'none',
    availabilityZones: ['us-east-1a', 'us-east-1b'],
    publicSubnetCidrs: ['10.200.0.0/20', '10.200.16.0/20'],
    privateSubnetCidrs: ['10.200.128.0/20', '10.200.144.0/20'],
    natGateways: 'zonal',
    vpcEndpoints: 's3-gateway',
    dnsHostnames: true,
    dnsResolution: true,
    tags: [{ key: 'team', value: 'web' }],
    ...overrides,
  };
}

/** Every create answers a predictable ID made from its input, every wait is already done. */
function mockEmulator() {
  let counter = 0;
  const nextId = (prefix: string) => {
    counter += 1;
    return `${prefix}-0${counter.toString(16)}`;
  };
  ec2Mock.on(CreateVpcCommand).resolves({ Vpc: { VpcId: VPC_ID, State: 'pending' } });
  ec2Mock.on(ModifyVpcAttributeCommand).resolves({});
  ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [{ VpcId: VPC_ID, State: 'available' }] });
  ec2Mock.on(CreateSubnetCommand).callsFake(() => ({ Subnet: { SubnetId: nextId('subnet') } }));
  ec2Mock
    .on(CreateInternetGatewayCommand)
    .resolves({ InternetGateway: { InternetGatewayId: 'igw-0new' } });
  ec2Mock.on(AttachInternetGatewayCommand).resolves({});
  ec2Mock
    .on(CreateRouteTableCommand)
    .callsFake(() => ({ RouteTable: { RouteTableId: nextId('rtb') } }));
  ec2Mock.on(CreateRouteCommand).resolves({ Return: true });
  ec2Mock.on(AssociateRouteTableCommand).resolves({ AssociationId: 'rtbassoc-0new' });
  ec2Mock.on(AllocateAddressCommand).callsFake(() => ({ AllocationId: nextId('eipalloc') }));
  ec2Mock
    .on(CreateNatGatewayCommand)
    .callsFake(() => ({ NatGateway: { NatGatewayId: nextId('nat'), State: 'pending' } }));
  ec2Mock.on(DescribeNatGatewaysCommand).callsFake((request: { NatGatewayIds: string[] }) => ({
    NatGateways: request.NatGatewayIds.map((id) => ({ NatGatewayId: id, State: 'available' })),
  }));
  ec2Mock.on(CreateVpcEndpointCommand).resolves({ VpcEndpoint: { VpcEndpointId: 'vpce-0new' } });
  ec2Mock.on(DescribeRouteTablesCommand).callsFake((request: { RouteTableIds: string[] }) => ({
    RouteTables: request.RouteTableIds.map((id) => ({ RouteTableId: id })),
  }));
  ec2Mock
    .on(CreateVpcEncryptionControlCommand)
    .resolves({ VpcEncryptionControl: { VpcEncryptionControlId: 'vec-0new' } });
}

function routes() {
  return createVpcWorkflowsRoutes(createTestContext());
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('POST /api/vpc/vpc-workflows', () => {
  it('should run every step and report each created resource', async () => {
    // Arrange
    mockEmulator();

    // Act
    const response = await callRoutes(routes(), '/', 'POST', workflowBody());

    // Assert
    expect(response.status).toBe(201);
    const { workflow } = response.body as WorkflowBody;
    expect(workflow.vpcId).toBe(VPC_ID);
    expect(workflow.status).toBe('complete');
    expect(workflow.steps.every((step) => step.status === 'complete')).toBe(true);
    expect(workflow.steps.slice(0, 5)).toEqual([
      { label: 'Create VPC', resourceId: VPC_ID, status: 'complete' },
      { label: 'Enable DNS hostnames', status: 'complete' },
      { label: 'Enable DNS resolution', status: 'complete' },
      { label: 'Verifying VPC creation', resourceId: VPC_ID, status: 'complete' },
      { label: 'Create subnet', resourceId: 'subnet-01', status: 'complete' },
    ]);
    expect(workflow.steps.find((step) => step.label === 'Create S3 endpoint')).toEqual({
      label: 'Create S3 endpoint',
      resourceId: 'vpce-0new',
      status: 'complete',
    });
  });

  it('should tag every resource with its generated Name and the additional tags', async () => {
    // Arrange
    mockEmulator();

    // Act
    await callRoutes(routes(), '/', 'POST', workflowBody());

    // Assert
    expect(ec2Mock.commandCalls(CreateVpcCommand)[0]?.args[0].input.TagSpecifications).toEqual([
      {
        ResourceType: 'vpc',
        Tags: [
          { Key: 'Name', Value: 'lc-vpc-a-project-vpc' },
          { Key: 'team', Value: 'web' },
        ],
      },
    ]);
    expect(
      ec2Mock
        .commandCalls(CreateNatGatewayCommand)
        .map((call) => call.args[0].input.TagSpecifications?.[0]?.Tags?.[0]?.Value),
    ).toEqual([
      'lc-vpc-a-project-nat-public1-us-east-1a',
      'lc-vpc-a-project-nat-public2-us-east-1b',
    ]);
  });

  it('should wire the routes, the NAT gateways and the S3 endpoint to the created IDs', async () => {
    // Arrange
    mockEmulator();

    // Act
    await callRoutes(routes(), '/', 'POST', workflowBody());

    // Assert
    const subnetIds = ['subnet-01', 'subnet-02'];
    expect(
      ec2Mock.commandCalls(CreateNatGatewayCommand).map((call) => call.args[0].input),
    ).toMatchObject([
      { SubnetId: subnetIds[0], AllocationId: 'eipalloc-06', ConnectivityType: 'public' },
      { SubnetId: subnetIds[1], AllocationId: 'eipalloc-07', ConnectivityType: 'public' },
    ]);
    expect(ec2Mock.commandCalls(CreateRouteCommand).map((call) => call.args[0].input)).toEqual([
      { RouteTableId: 'rtb-05', DestinationCidrBlock: '0.0.0.0/0', GatewayId: 'igw-0new' },
      { RouteTableId: 'rtb-0a', DestinationCidrBlock: '0.0.0.0/0', NatGatewayId: 'nat-08' },
      { RouteTableId: 'rtb-0b', DestinationCidrBlock: '0.0.0.0/0', NatGatewayId: 'nat-09' },
    ]);
    expect(ec2Mock.commandCalls(CreateVpcEndpointCommand)[0]?.args[0].input).toMatchObject({
      VpcId: VPC_ID,
      VpcEndpointType: 'Gateway',
      ServiceName: 'com.amazonaws.us-east-1.s3',
      RouteTableIds: ['rtb-0a', 'rtb-0b'],
    });
  });

  it('should divide the IPv6 block among the subnets once the VPC has it', async () => {
    // Arrange
    mockEmulator();
    const association = (state: string) => ({
      Vpcs: [
        {
          VpcId: VPC_ID,
          State: 'available' as const,
          Ipv6CidrBlockAssociationSet: [
            { Ipv6CidrBlock: '2600:1f00:4:f00::/56', Ipv6CidrBlockState: { State: state } },
          ],
        },
      ],
    });
    ec2Mock
      .on(DescribeVpcsCommand)
      .resolvesOnce(association('associating') as object)
      .resolves(association('associated') as object);
    ec2Mock
      .on(CreateEgressOnlyInternetGatewayCommand)
      .resolves({ EgressOnlyInternetGateway: { EgressOnlyInternetGatewayId: 'eigw-0new' } });

    // Act
    const response = await callRoutes(
      routes(),
      '/',
      'POST',
      workflowBody({ natGateways: 'none', ipv6: 'amazon', egressOnlyInternetGateway: true }),
    );

    // Assert
    expect((response.body as WorkflowBody).workflow.status).toBe('complete');
    expect(ec2Mock.commandCalls(CreateVpcCommand)[0]?.args[0].input).toMatchObject({
      AmazonProvidedIpv6CidrBlock: true,
    });
    expect(
      ec2Mock.commandCalls(CreateSubnetCommand).map((call) => call.args[0].input.Ipv6CidrBlock),
    ).toEqual([
      '2600:1f00:4:f00::/64',
      '2600:1f00:4:f01::/64',
      '2600:1f00:4:f02::/64',
      '2600:1f00:4:f03::/64',
    ]);
    expect(
      ec2Mock
        .commandCalls(CreateRouteCommand)
        .map((call) => call.args[0].input)
        .filter((route) => route.DestinationIpv6CidrBlock === '::/0')
        .map((route) => route.GatewayId ?? route.EgressOnlyInternetGatewayId),
    ).toEqual(['igw-0new', 'eigw-0new', 'eigw-0new']);
  });

  it.each([
    ['no IPv6 block', { egressOnlyInternetGateway: true }],
    [
      'no private subnets',
      { ipv6: 'amazon', egressOnlyInternetGateway: true, privateSubnetCidrs: [] },
    ],
  ])('should refuse an egress-only internet gateway with %s', async (_case, overrides) => {
    // Act
    const response = await callRoutes(routes(), '/', 'POST', workflowBody(overrides));

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateVpcCommand)).toHaveLength(0);
  });

  it('should stop at a failed step and leave the later steps not started', async () => {
    // Arrange
    mockEmulator();
    ec2Mock
      .on(CreateSubnetCommand, { CidrBlock: '10.200.16.0/20' })
      .rejects(emulatorError('InvalidSubnet.Conflict', 'The CIDR conflicts with another subnet'));

    // Act
    const response = await callRoutes(routes(), '/', 'POST', workflowBody());

    // Assert
    expect(response.status).toBe(201);
    const { workflow } = response.body as WorkflowBody;
    expect(workflow.status).toBe('failed');
    expect(workflow.vpcId).toBe(VPC_ID);
    const failedIndex = workflow.steps.findIndex((step) => step.status === 'failed');
    expect(workflow.steps[failedIndex]).toEqual({
      label: 'Create subnet',
      status: 'failed',
      error: 'The CIDR conflicts with another subnet',
    });
    expect(
      workflow.steps.slice(failedIndex + 1).every((step) => step.status === 'not-started'),
    ).toBe(true);
    expect(ec2Mock.commandCalls(CreateInternetGatewayCommand)).toHaveLength(0);
  });

  it('should fail the wait step when a NAT gateway fails', async () => {
    // Arrange
    mockEmulator();
    ec2Mock.on(DescribeNatGatewaysCommand).resolves({
      NatGateways: [
        { NatGatewayId: 'nat-08', State: 'failed', FailureMessage: 'The Elastic IP is in use.' },
      ],
    });

    // Act
    const response = await callRoutes(routes(), '/', 'POST', workflowBody());

    // Assert
    const { workflow } = response.body as WorkflowBody;
    expect(workflow.steps.find((step) => step.status === 'failed')).toEqual({
      label: 'Wait NAT Gateways to activate',
      status: 'failed',
      error: 'The Elastic IP is in use.',
    });
  });

  it('should answer the emulator error when the VPC itself cannot be created', async () => {
    // Arrange
    ec2Mock
      .on(CreateVpcCommand)
      .rejects(emulatorError('InvalidVpc.Range', "The CIDR '10.200.0.0/16' is invalid."));

    // Act
    const response = await callRoutes(routes(), '/', 'POST', workflowBody());

    // Assert
    expect(response).toEqual({
      status: 400,
      body: {
        error: { code: 'InvalidVpc.Range', message: "The CIDR '10.200.0.0/16' is invalid." },
      },
    });
  });

  it('should create the encryption control after the DNS settings', async () => {
    // Arrange
    mockEmulator();

    // Act
    const response = await callRoutes(
      routes(),
      '/',
      'POST',
      workflowBody({ encryptionControl: 'monitor' }),
    );

    // Assert
    const { workflow } = response.body as WorkflowBody;
    expect(workflow.steps[3]).toEqual({
      label: 'Create encryption control',
      resourceId: 'vec-0new',
      status: 'complete',
    });
  });

  it.each([
    ['a VPC block larger than /16', { cidrBlock: '10.0.0.0/8' }],
    ['the same AZ twice', { availabilityZones: ['us-east-1a', 'us-east-1a'] }],
    ['one public subnet for two AZs', { publicSubnetCidrs: ['10.200.0.0/20'] }],
    [
      'three private subnets for two AZs',
      {
        privateSubnetCidrs: ['10.200.128.0/20', '10.200.144.0/20', '10.200.160.0/20'],
      },
    ],
    ['NAT gateways without public subnets', { publicSubnetCidrs: [] }],
    ['DNS hostnames without DNS resolution', { dnsResolution: false }],
    ['a subnet outside the VPC', { publicSubnetCidrs: ['10.201.0.0/20', '10.200.16.0/20'] }],
    ['overlapping subnets', { publicSubnetCidrs: ['10.200.0.0/20', '10.200.0.0/24'] }],
    ['a Name tag in the additional tags', { tags: [{ key: 'Name', value: 'x' }] }],
    ['an empty Name tag value', { namePrefix: '' }],
  ])('should answer 400 before creating anything for %s', async (_case, overrides) => {
    // Act
    const response = await callRoutes(routes(), '/', 'POST', workflowBody(overrides));

    // Assert
    expect(response.status).toBe(400);
    expect((response.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});
