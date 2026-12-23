import {
  DescribeInstancesCommand,
  DescribeLaunchTemplateVersionsCommand,
  DescribeNetworkInterfacesCommand,
  DescribeSecurityGroupsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  DescribeLoadBalancersCommand as DescribeClassicLoadBalancersCommand,
  ElasticLoadBalancingClient,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createSecurityGroupsRoutes } from './routes.js';

const GROUP_ID = 'sg-0000000000000000a';
const OTHER_GROUP_ID = 'sg-0000000000000000b';

const ec2Mock = mockClient(EC2Client);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const elbMock = mockClient(ElasticLoadBalancingClient);
const routes = createSecurityGroupsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
  elbv2Mock.reset();
  elbMock.reset();
  ec2Mock.on(DescribeInstancesCommand).resolves({ Reservations: [] });
  ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({ NetworkInterfaces: [] });
  ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({ LaunchTemplateVersions: [] });
  ec2Mock.on(DescribeSecurityGroupsCommand).resolves({ SecurityGroups: [] });
  elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [] });
  elbMock.on(DescribeClassicLoadBalancersCommand).resolves({ LoadBalancerDescriptions: [] });
});

function listRelatedResources() {
  return callRoutes(routes, `/${GROUP_ID}/related-resources`);
}

describe('GET /:groupId/related-resources', () => {
  it('should list the resources of every type that use the group', async () => {
    // Arrange
    ec2Mock.on(DescribeInstancesCommand).resolves({
      Reservations: [
        { Instances: [{ InstanceId: 'i-0a', Tags: [{ Key: 'Name', Value: 'web-1' }] }] },
      ],
    });
    ec2Mock
      .on(DescribeNetworkInterfacesCommand)
      .resolves({ NetworkInterfaces: [{ NetworkInterfaceId: 'eni-0a' }] });
    elbv2Mock.on(DescribeLoadBalancersCommand).resolves({
      LoadBalancers: [
        { LoadBalancerName: 'front', SecurityGroups: [GROUP_ID] },
        { LoadBalancerName: 'other', SecurityGroups: [OTHER_GROUP_ID] },
      ],
    });
    elbMock.on(DescribeClassicLoadBalancersCommand).resolves({
      LoadBalancerDescriptions: [{ LoadBalancerName: 'old', SecurityGroups: [GROUP_ID] }],
    });

    // Act
    const response = await listRelatedResources();

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        relatedResources: [
          { type: 'instance', id: 'i-0a', name: 'web-1' },
          { type: 'network-interface', id: 'eni-0a', name: null },
          { type: 'load-balancer', id: 'front', name: 'front' },
          { type: 'classic-load-balancer', id: 'old', name: 'old' },
        ],
      },
    });
  });

  it('should list a launch template once when several versions use the group', async () => {
    // Arrange
    const template = { LaunchTemplateId: 'lt-0a', LaunchTemplateName: 'web' };
    ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
      LaunchTemplateVersions: [
        { ...template, LaunchTemplateData: { SecurityGroupIds: [GROUP_ID] } },
        {
          ...template,
          LaunchTemplateData: { NetworkInterfaces: [{ DeviceIndex: 0, Groups: [GROUP_ID] }] },
        },
        {
          LaunchTemplateId: 'lt-0b',
          LaunchTemplateName: 'app',
          LaunchTemplateData: { SecurityGroupIds: [OTHER_GROUP_ID] },
        },
      ],
    });

    // Act
    const response = await listRelatedResources();

    // Assert
    expect(response.body).toEqual({
      relatedResources: [{ type: 'launch-template', id: 'lt-0a', name: 'web' }],
    });
  });

  it('should list the groups whose rules reference the group, but not the group itself', async () => {
    // Arrange
    ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
      SecurityGroups: [
        { GroupId: GROUP_ID, GroupName: 'web' },
        { GroupId: OTHER_GROUP_ID, GroupName: 'db' },
      ],
    });

    // Act
    const response = await listRelatedResources();

    // Assert
    expect(response.body).toEqual({
      relatedResources: [{ type: 'security-group', id: OTHER_GROUP_ID, name: 'db' }],
    });
    expect(
      ec2Mock
        .commandCalls(DescribeSecurityGroupsCommand)
        .map((call) => call.args[0].input.Filters?.[0]?.Name),
    ).toEqual(['ip-permission.group-id', 'egress.ip-permission.group-id']);
  });
});
