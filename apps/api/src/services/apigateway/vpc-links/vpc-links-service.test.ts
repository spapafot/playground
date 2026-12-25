import {
  APIGatewayClient,
  CreateVpcLinkCommand as CreateRestVpcLinkCommand,
  GetVpcLinksCommand as GetRestVpcLinksCommand,
  UpdateVpcLinkCommand as UpdateRestVpcLinkCommand,
} from '@aws-sdk/client-api-gateway';
import {
  ApiGatewayV2Client,
  CreateVpcLinkCommand as CreateHttpVpcLinkCommand,
  GetVpcLinksCommand as GetHttpVpcLinksCommand,
} from '@aws-sdk/client-apigatewayv2';
import {
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createVpcLinksService } from './vpc-links-service.js';
import { createHttpVpcLinkSchema, createRestVpcLinkSchema } from './routes.js';

const NLB_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/net/internal/50dc6c495c0c9188';

const restMock = mockClient(APIGatewayClient);
const httpMock = mockClient(ApiGatewayV2Client);
const ec2Mock = mockClient(EC2Client);
const elbMock = mockClient(ElasticLoadBalancingV2Client);
const service = createVpcLinksService(createTestApigatewayContext());

beforeEach(() => {
  restMock.reset();
  httpMock.reset();
  ec2Mock.reset();
  elbMock.reset();
});

describe('REST VPC links', () => {
  it('should list the links by name with their target and status', async () => {
    // Arrange
    restMock.on(GetRestVpcLinksCommand).resolves({
      items: [
        { id: 'v2', name: 'zeta', targetArns: [NLB_ARN], status: 'AVAILABLE' },
        { id: 'v1', name: 'alpha', targetArns: [NLB_ARN], status: 'PENDING' },
      ],
    });

    // Act
    const links = await service.listRestVpcLinks();

    // Assert
    expect(links).toEqual([
      {
        id: 'v1',
        name: 'alpha',
        description: null,
        targetArns: [NLB_ARN],
        status: 'PENDING',
        statusMessage: null,
      },
      {
        id: 'v2',
        name: 'zeta',
        description: null,
        targetArns: [NLB_ARN],
        status: 'AVAILABLE',
        statusMessage: null,
      },
    ]);
  });

  it('should leave out empty tags and description when creating', async () => {
    // Arrange
    restMock.on(CreateRestVpcLinkCommand).resolves({ id: 'v1', name: 'link' });

    // Act
    await service.createRestVpcLink({
      name: 'link',
      description: '',
      targetArns: [NLB_ARN],
      tags: {},
    });

    // Assert
    expect(restMock.commandCalls(CreateRestVpcLinkCommand)[0]?.args[0].input).toEqual({
      name: 'link',
      description: undefined,
      targetArns: [NLB_ARN],
      tags: undefined,
    });
  });

  it('should replace the name and the description', async () => {
    // Arrange
    restMock.on(UpdateRestVpcLinkCommand).resolves({ id: 'v1', name: 'renamed' });

    // Act
    await service.updateRestVpcLink('v1', { name: 'renamed', description: '' });

    // Assert
    expect(restMock.commandCalls(UpdateRestVpcLinkCommand)[0]?.args[0].input).toEqual({
      vpcLinkId: 'v1',
      patchOperations: [
        { op: 'replace', path: '/name', value: 'renamed' },
        { op: 'replace', path: '/description', value: '' },
      ],
    });
  });

  it('should leave the description alone when only the name changes', async () => {
    // Arrange
    restMock.on(UpdateRestVpcLinkCommand).resolves({ id: 'v1', name: 'renamed' });

    // Act
    await service.updateRestVpcLink('v1', { name: 'renamed' });

    // Assert
    expect(restMock.commandCalls(UpdateRestVpcLinkCommand)[0]?.args[0].input).toEqual({
      vpcLinkId: 'v1',
      patchOperations: [{ op: 'replace', path: '/name', value: 'renamed' }],
    });
  });

  it('should take one network load balancer only', () => {
    // Act
    const twoTargets = createRestVpcLinkSchema.safeParse({
      name: 'link',
      description: '',
      targetArns: [NLB_ARN, NLB_ARN],
      tags: {},
    });

    // Assert
    expect(twoTargets.success).toBe(false);
  });
});

describe('HTTP VPC links', () => {
  it('should follow the pages of GetVpcLinks', async () => {
    // Arrange
    httpMock
      .on(GetHttpVpcLinksCommand)
      .resolvesOnce({
        Items: [{ VpcLinkId: 'h2', Name: 'b', SubnetIds: [], SecurityGroupIds: [] }],
        NextToken: 't',
      })
      .resolves({ Items: [{ VpcLinkId: 'h1', Name: 'a', SubnetIds: [], SecurityGroupIds: [] }] });

    // Act
    const links = await service.listHttpVpcLinks();

    // Assert
    expect(links.map((link) => link.id)).toEqual(['h1', 'h2']);
    expect(httpMock.commandCalls(GetHttpVpcLinksCommand)[1]?.args[0].input).toEqual({
      NextToken: 't',
    });
  });

  it('should create a link in the chosen subnets', async () => {
    // Arrange
    httpMock.on(CreateHttpVpcLinkCommand).resolves({ VpcLinkId: 'h1', Name: 'link' });

    // Act
    const link = await service.createHttpVpcLink({
      name: 'link',
      subnetIds: ['subnet-1a'],
      securityGroupIds: ['sg-1a'],
      tags: { team: 'core' },
    });

    // Assert
    expect(httpMock.commandCalls(CreateHttpVpcLinkCommand)[0]?.args[0].input).toEqual({
      Name: 'link',
      SubnetIds: ['subnet-1a'],
      SecurityGroupIds: ['sg-1a'],
      Tags: { team: 'core' },
    });
    expect(link.id).toBe('h1');
  });

  it('should need at least one subnet', () => {
    expect(
      createHttpVpcLinkSchema.safeParse({
        name: 'link',
        subnetIds: [],
        securityGroupIds: [],
        tags: {},
      }).success,
    ).toBe(false);
  });
});

describe('getNetwork', () => {
  it('should list load balancers, subnets with their Name tag and security groups', async () => {
    // Arrange
    elbMock.on(DescribeLoadBalancersCommand).resolves({
      LoadBalancers: [
        {
          LoadBalancerArn: NLB_ARN,
          LoadBalancerName: 'internal',
          Type: 'network',
          Scheme: 'internal',
        },
      ],
    });
    ec2Mock.on(DescribeSubnetsCommand).resolves({
      Subnets: [
        {
          SubnetId: 'subnet-1a',
          VpcId: 'vpc-1',
          AvailabilityZone: 'us-east-1a',
          Tags: [{ Key: 'Name', Value: 'private-a' }],
        },
      ],
    });
    ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
      SecurityGroups: [{ GroupId: 'sg-1a', VpcId: 'vpc-1', GroupName: 'default' }],
    });

    // Act
    const network = await service.getNetwork();

    // Assert
    expect(network).toEqual({
      loadBalancers: [{ arn: NLB_ARN, name: 'internal', type: 'network', scheme: 'internal' }],
      subnets: [
        { id: 'subnet-1a', vpcId: 'vpc-1', availabilityZone: 'us-east-1a', name: 'private-a' },
      ],
      securityGroups: [{ id: 'sg-1a', vpcId: 'vpc-1', name: 'default' }],
    });
  });
});
