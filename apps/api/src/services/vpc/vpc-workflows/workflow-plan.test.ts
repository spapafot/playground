import { describe, expect, it } from 'vitest';
import { buildWorkflowPlan, type VpcWorkflowInput } from './workflow-plan.js';

function input(overrides: Partial<VpcWorkflowInput> = {}): VpcWorkflowInput {
  return {
    namePrefix: 'project',
    cidrBlock: '10.0.0.0/16',
    tenancy: 'default',
    encryptionControl: 'none',
    availabilityZones: ['us-east-1a', 'us-east-1b'],
    publicSubnetCidrs: ['10.0.0.0/20', '10.0.16.0/20'],
    privateSubnetCidrs: ['10.0.128.0/20', '10.0.144.0/20'],
    natGateways: 'none',
    vpcEndpoints: 's3-gateway',
    ipv6: 'none',
    egressOnlyInternetGateway: false,
    dnsHostnames: true,
    dnsResolution: true,
    tags: [],
    ...overrides,
  };
}

function names(plan: ReturnType<typeof buildWorkflowPlan>): Array<string | null> {
  return plan.flatMap((step) => ('name' in step.action ? [step.action.name] : []));
}

describe('buildWorkflowPlan', () => {
  it('should list the console steps in order for the default form', () => {
    // Act
    const plan = buildWorkflowPlan(input());

    // Assert
    expect(plan.map((step) => step.label)).toEqual([
      'Create VPC',
      'Enable DNS hostnames',
      'Enable DNS resolution',
      'Verifying VPC creation',
      'Create subnet',
      'Create subnet',
      'Create subnet',
      'Create subnet',
      'Create internet gateway',
      'Attach internet gateway to the VPC',
      'Create route table',
      'Create route',
      'Associate route table',
      'Associate route table',
      'Create route table',
      'Associate route table',
      'Create route table',
      'Associate route table',
      'Create S3 endpoint',
      'Verifying route table creation',
    ]);
  });

  it('should generate the captured names from the Name tag value', () => {
    // Act
    const plan = buildWorkflowPlan(input());

    // Assert
    expect(names(plan)).toEqual([
      'project-vpc',
      'project-subnet-public1-us-east-1a',
      'project-subnet-public2-us-east-1b',
      'project-subnet-private1-us-east-1a',
      'project-subnet-private2-us-east-1b',
      'project-igw',
      'project-rtb-public',
      'project-rtb-private1-us-east-1a',
      'project-rtb-private2-us-east-1b',
      'project-vpce-s3',
    ]);
  });

  it('should leave every name out when auto-generation is off', () => {
    // Act
    const plan = buildWorkflowPlan(input({ namePrefix: null }));

    // Assert
    expect(names(plan).every((name) => name === null)).toBe(true);
  });

  it('should put the private subnets round the AZs when there are two per AZ', () => {
    // Act
    const plan = buildWorkflowPlan(
      input({
        privateSubnetCidrs: ['10.0.128.0/20', '10.0.144.0/20', '10.0.160.0/20', '10.0.176.0/20'],
      }),
    );

    // Assert
    const privateSubnets = plan.flatMap((step) =>
      step.action.type === 'create-subnet' && step.action.key.startsWith('subnet:private')
        ? [[step.action.availabilityZone, step.action.name]]
        : [],
    );
    expect(privateSubnets).toEqual([
      ['us-east-1a', 'project-subnet-private1-us-east-1a'],
      ['us-east-1b', 'project-subnet-private2-us-east-1b'],
      ['us-east-1a', 'project-subnet-private3-us-east-1a'],
      ['us-east-1b', 'project-subnet-private4-us-east-1b'],
    ]);
  });

  it('should add one NAT gateway per AZ and route each private subnet to its AZ', () => {
    // Act
    const plan = buildWorkflowPlan(input({ natGateways: 'zonal', vpcEndpoints: 'none' }));

    // Assert
    const natSteps = plan.filter((step) =>
      ['allocate-address', 'create-nat-gateway', 'wait-nat-gateways'].includes(step.action.type),
    );
    expect(
      natSteps.map((step) => [step.label, 'name' in step.action ? step.action.name : null]),
    ).toEqual([
      ['Allocate elastic IP', 'project-eip-us-east-1a'],
      ['Allocate elastic IP', 'project-eip-us-east-1b'],
      ['Create NAT gateway', 'project-nat-public1-us-east-1a'],
      ['Create NAT gateway', 'project-nat-public2-us-east-1b'],
      ['Wait NAT Gateways to activate', null],
    ]);
    const natRoutes = plan.flatMap((step) =>
      step.action.type === 'create-route' && step.action.target.kind === 'nat-gateway'
        ? [[step.action.routeTableKey, step.action.target.natGatewayKey]]
        : [],
    );
    expect(natRoutes).toEqual([
      ['rtb:private:1', 'nat:us-east-1a'],
      ['rtb:private:2', 'nat:us-east-1b'],
    ]);
  });

  it('should give every subnet its own IPv6 block and route IPv6 traffic out', () => {
    // Act
    const plan = buildWorkflowPlan(input({ ipv6: 'amazon', egressOnlyInternetGateway: true }));

    // Assert
    const actions = plan.map((step) => step.action);
    expect(
      actions.flatMap((action) => (action.type === 'create-subnet' ? [action.ipv6Index] : [])),
    ).toEqual([0, 1, 2, 3]);
    expect(
      actions.flatMap((action) =>
        action.type === 'create-route' && action.destination === '::/0'
          ? [[action.routeTableKey, action.target.kind]]
          : [],
      ),
    ).toEqual([
      ['rtb:public', 'internet-gateway'],
      ['rtb:private:1', 'egress-only-internet-gateway'],
      ['rtb:private:2', 'egress-only-internet-gateway'],
    ]);
    expect(names(plan)).toContain('project-eigw');
  });

  it('should attach the S3 endpoint to the private route tables', () => {
    // Act
    const plan = buildWorkflowPlan(input());

    // Assert
    const endpoint = plan.find((step) => step.action.type === 'create-s3-endpoint');
    expect(endpoint?.action).toMatchObject({ routeTableKeys: ['rtb:private:1', 'rtb:private:2'] });
  });

  it('should attach the S3 endpoint to the public route table when there are no private ones', () => {
    // Act
    const plan = buildWorkflowPlan(input({ privateSubnetCidrs: [] }));

    // Assert
    const endpoint = plan.find((step) => step.action.type === 'create-s3-endpoint');
    expect(endpoint?.action).toMatchObject({ routeTableKeys: ['rtb:public'] });
  });

  it('should create only the VPC steps when there are no subnets', () => {
    // Act
    const plan = buildWorkflowPlan(
      input({
        availabilityZones: ['us-east-1a'],
        publicSubnetCidrs: [],
        privateSubnetCidrs: [],
        vpcEndpoints: 'none',
        dnsHostnames: false,
        dnsResolution: false,
        encryptionControl: 'enforce',
      }),
    );

    // Assert
    expect(plan.map((step) => step.label)).toEqual([
      'Create VPC',
      'Disable DNS resolution',
      'Create encryption control',
      'Verifying VPC creation',
    ]);
  });
});
