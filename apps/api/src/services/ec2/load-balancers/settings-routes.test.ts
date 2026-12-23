import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  DescribeListenersCommand,
  DescribeLoadBalancersCommand,
  DescribeRulesCommand,
  DescribeTagsCommand,
  DescribeTargetGroupsCommand,
  DescribeTargetHealthCommand,
  ElasticLoadBalancingV2Client,
  ElasticLoadBalancingV2ServiceException,
  type LoadBalancer,
  SetIpAddressTypeCommand,
  SetSecurityGroupsCommand,
  SetSubnetsCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  AssociateWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLForResourceCommand,
  ListWebACLsCommand,
  WAFV2Client,
  WAFV2ServiceException,
} from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createLoadBalancersRoutes } from './routes.js';

const ELB_ARN_PREFIX = 'arn:aws:elasticloadbalancing:us-east-1:000000000000';
const ALB_ARN = `${ELB_ARN_PREFIX}:loadbalancer/app/web/91ed53c2`;
const NLB_ARN = `${ELB_ARN_PREFIX}:loadbalancer/net/front/27fd0b69`;
const TG_ARN = `${ELB_ARN_PREFIX}:targetgroup/web-tg/c11b0633`;
const LISTENER_ARN = `${ELB_ARN_PREFIX}:listener/app/web/91ed53c2/be79804c`;
const WEB_ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shield/1111';
const SUBNETS = ['subnet-00000000000000007', 'subnet-00000000000000009'];
const WINDOW = 'startTime=1798000000000&endTime=1798003600000&period=60';

const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const wafMock = mockClient(WAFV2Client);
const cloudWatchMock = mockClient(CloudWatchClient);
const routes = createLoadBalancersRoutes(createTestContext());

function mockLoadBalancer(
  type: 'application' | 'network',
  settings: Partial<LoadBalancer> = {},
): void {
  const isApplication = type === 'application';
  elbv2Mock.on(DescribeLoadBalancersCommand).resolves({
    LoadBalancers: [
      {
        LoadBalancerArn: isApplication ? ALB_ARN : NLB_ARN,
        LoadBalancerName: isApplication ? 'web' : 'front',
        Type: type,
        ...settings,
      },
    ],
  });
}

function refusal(name: string, message: string) {
  return new ElasticLoadBalancingV2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  elbv2Mock.reset();
  wafMock.reset();
  cloudWatchMock.reset();
});

describe('load balancer settings routes', () => {
  describe('network settings', () => {
    it('should add and remove subnets and keep the others', async () => {
      // Arrange
      const [kept, removed, added] = ['subnet-0a', 'subnet-0b', 'subnet-0c'];
      mockLoadBalancer('application', {
        AvailabilityZones: [{ SubnetId: kept }, { SubnetId: removed }],
      });
      elbv2Mock.on(SetSubnetsCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/elbv2/web/subnets', 'PATCH', {
        addedSubnetIds: [added],
        removedSubnetIds: [removed],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(elbv2Mock.commandCalls(SetSubnetsCommand)[0]?.args[0].input).toEqual({
        LoadBalancerArn: ALB_ARN,
        Subnets: [kept, added],
      });
    });

    it('should keep a security group that was added meanwhile, and one at least', async () => {
      // Arrange
      mockLoadBalancer('application', { SecurityGroups: ['sg-0a', 'sg-0b'] });
      elbv2Mock.on(SetSecurityGroupsCommand).resolves({});

      // Act
      const changed = await callRoutes(routes, '/elbv2/web/security-groups', 'PATCH', {
        addedGroupIds: ['sg-0c'],
        removedGroupIds: ['sg-0a'],
      });
      const emptied = await callRoutes(routes, '/elbv2/web/security-groups', 'PATCH', {
        removedGroupIds: ['sg-0a', 'sg-0b'],
      });

      // Assert
      expect(changed.status).toBe(204);
      expect(emptied).toMatchObject({
        status: 400,
        body: { error: { message: expect.stringMatching(/has changed since.*security groups/) } },
      });
      const calls = elbv2Mock.commandCalls(SetSecurityGroupsCommand);
      expect(calls.map((call) => call.args[0].input.SecurityGroups)).toEqual([['sg-0b', 'sg-0c']]);
    });

    it.each([
      { type: 'application', path: '/elbv2/web', left: 1 },
      { type: 'network', path: '/elbv2/front', left: 0 },
    ] as const)(
      'should say that the $type load balancer changed when $left subnets are left',
      async ({ type, path, left }) => {
        // Arrange
        mockLoadBalancer(type, {
          AvailabilityZones: SUBNETS.slice(0, left + 1).map((SubnetId) => ({ SubnetId })),
        });

        // Act
        const response = await callRoutes(routes, `${path}/subnets`, 'PATCH', {
          removedSubnetIds: SUBNETS.slice(0, 1),
        });

        // Assert
        expect(response).toEqual({
          status: 400,
          body: {
            error: { code: 'ValidationError', message: expect.stringMatching(/has changed since/) },
          },
        });
        expect(elbv2Mock.commandCalls(SetSubnetsCommand)).toHaveLength(0);
      },
    );

    it('should pass on why the emulator refuses an IP address type', async () => {
      // Arrange
      mockLoadBalancer('application');
      elbv2Mock
        .on(SetIpAddressTypeCommand)
        .rejects(
          refusal(
            'ValidationError',
            'You must specify subnets with an associated IPv6 CIDR block.',
          ),
        );

      // Act
      const response = await callRoutes(routes, '/elbv2/web/ip-address-type', 'PUT', {
        ipAddressType: 'dualstack',
      });

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: {
          error: { message: 'You must specify subnets with an associated IPv6 CIDR block.' },
        },
      });
    });

    it('should refuse an unknown IP address type', async () => {
      // Act
      const response = await callRoutes(routes, '/elbv2/web/ip-address-type', 'PUT', {
        ipAddressType: 'ipv6',
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('web ACL', () => {
    it('should list every regional web ACL by name', async () => {
      // Arrange
      wafMock.on(ListWebACLsCommand).resolves({
        // The emulator sends a marker with the last page too
        NextMarker: 'shield',
        WebACLs: [
          { Name: 'shield', ARN: WEB_ACL_ARN, Description: '' },
          { Name: 'bots', ARN: `${WEB_ACL_ARN}-bots`, Description: 'Stops bots' },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/web-acls');

      // Assert
      expect(response.body).toEqual({
        webAcls: [
          { name: 'bots', arn: `${WEB_ACL_ARN}-bots`, description: 'Stops bots' },
          { name: 'shield', arn: WEB_ACL_ARN, description: null },
        ],
      });
      expect(wafMock.commandCalls(ListWebACLsCommand)).toHaveLength(1);
      expect(wafMock.commandCalls(ListWebACLsCommand)[0]?.args[0].input.Scope).toBe('REGIONAL');
    });

    it('should answer null for a load balancer without one', async () => {
      // Arrange
      mockLoadBalancer('application');
      wafMock.on(GetWebACLForResourceCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/elbv2/web/web-acl');

      // Assert
      expect(response.body).toEqual({ webAcl: null });
    });

    it('should not ask WAF about a Network Load Balancer', async () => {
      // Arrange
      mockLoadBalancer('network');

      // Act
      const response = await callRoutes(routes, '/elbv2/front/web-acl');

      // Assert
      expect(response.body).toEqual({ webAcl: null });
      expect(wafMock.calls()).toHaveLength(0);
    });

    it('should put a web ACL on and take it off', async () => {
      // Arrange
      mockLoadBalancer('application');
      wafMock.on(AssociateWebACLCommand).resolves({});
      wafMock.on(DisassociateWebACLCommand).resolves({});

      // Act
      const on = await callRoutes(routes, '/elbv2/web/web-acl', 'PUT', { webAclArn: WEB_ACL_ARN });
      const off = await callRoutes(routes, '/elbv2/web/web-acl', 'PUT', { webAclArn: null });

      // Assert
      expect([on.status, off.status]).toEqual([204, 204]);
      expect(wafMock.commandCalls(AssociateWebACLCommand)[0]?.args[0].input).toEqual({
        ResourceArn: ALB_ARN,
        WebACLArn: WEB_ACL_ARN,
      });
      expect(wafMock.commandCalls(DisassociateWebACLCommand)[0]?.args[0].input).toEqual({
        ResourceArn: ALB_ARN,
      });
    });

    it('should delete the new load balancer again when its web ACL is refused', async () => {
      // Arrange
      elbv2Mock
        .on(DescribeLoadBalancersCommand)
        .rejects(refusal('LoadBalancerNotFoundException', 'Not found'));
      elbv2Mock
        .on(CreateLoadBalancerCommand)
        .resolves({ LoadBalancers: [{ LoadBalancerArn: ALB_ARN, Type: 'application' }] });
      elbv2Mock.on(DeleteLoadBalancerCommand).resolves({});
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(AssociateWebACLCommand).rejects(
        new WAFV2ServiceException({
          name: 'WAFNonexistentItemException',
          message: 'The web ACL does not exist',
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'web',
        type: 'application',
        subnetIds: SUBNETS,
        webAclArn: WEB_ACL_ARN,
      });

      // Assert
      expect(response.status).toBe(404);
      // An association that outlives its load balancer can never be removed
      const [disassociation] = wafMock.commandCalls(DisassociateWebACLCommand);
      const [deletion] = elbv2Mock.commandCalls(DeleteLoadBalancerCommand);
      expect(disassociation?.args[0].input).toEqual({ ResourceArn: ALB_ARN });
      expect(deletion?.args[0].input).toEqual({ LoadBalancerArn: ALB_ARN });
      expect(disassociation?.calledBefore(deletion as never)).toBe(true);
    });

    it('should refuse a web ACL for a Network Load Balancer', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'front',
        type: 'network',
        subnetIds: SUBNETS,
        webAclArn: WEB_ACL_ARN,
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should take the web ACL off before it deletes the load balancer', async () => {
      // Arrange
      mockLoadBalancer('application');
      wafMock.on(GetWebACLForResourceCommand).resolves({
        WebACL: { Name: 'shield', ARN: WEB_ACL_ARN } as never,
      });
      wafMock.on(DisassociateWebACLCommand).resolves({});
      elbv2Mock.on(DeleteLoadBalancerCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/elbv2/web', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(wafMock.commandCalls(DisassociateWebACLCommand)).toHaveLength(1);
      expect(wafMock.commandCalls(AssociateWebACLCommand)).toHaveLength(0);
    });

    it('should put the web ACL back when the delete is refused', async () => {
      // Arrange
      mockLoadBalancer('application');
      wafMock.on(GetWebACLForResourceCommand).resolves({
        WebACL: { Name: 'shield', ARN: WEB_ACL_ARN } as never,
      });
      wafMock.on(DisassociateWebACLCommand).resolves({});
      wafMock.on(AssociateWebACLCommand).resolves({});
      elbv2Mock
        .on(DeleteLoadBalancerCommand)
        .rejects(refusal('OperationNotPermitted', 'Deletion protection is enabled'));

      // Act
      const response = await callRoutes(routes, '/elbv2/web', 'DELETE');

      // Assert
      expect(response).toMatchObject({
        body: { error: { message: 'Deletion protection is enabled' } },
      });
      expect(wafMock.commandCalls(AssociateWebACLCommand)[0]?.args[0].input).toEqual({
        ResourceArn: ALB_ARN,
        WebACLArn: WEB_ACL_ARN,
      });
    });
  });

  describe('metrics', () => {
    it('should read the requests per load balancer and the hosts per target group', async () => {
      // Arrange
      mockLoadBalancer('application');
      elbv2Mock
        .on(DescribeTargetGroupsCommand)
        .resolves({ TargetGroups: [{ TargetGroupArn: TG_ARN }] });
      cloudWatchMock.on(GetMetricDataCommand).callsFake(({ MetricDataQueries: queries }) => ({
        MetricDataResults: queries.map((query: { Id: string }) => ({
          Id: query.Id,
          Timestamps: [new Date('2026-12-23T12:00:00.000Z')],
          Values: [3],
        })),
      }));

      // Act
      const response = await callRoutes(routes, `/elbv2/web/metrics?${WINDOW}`);

      // Assert
      const { metrics } = response.body as { metrics: Array<{ id: string; label: string }> };
      expect(metrics).toContainEqual({
        id: 'requests',
        label: 'Requests',
        points: [{ timestamp: '2026-12-23T12:00:00.000Z', value: 3 }],
      });
      expect(metrics).toContainEqual(
        expect.objectContaining({ id: 'unhealthyHosts0', label: 'web-tg' }),
      );
      const dimensions = cloudWatchMock
        .commandCalls(GetMetricDataCommand)
        .map((call) => call.args[0].input.MetricDataQueries?.[0]?.MetricStat?.Metric?.Dimensions);
      expect(dimensions).toEqual([
        [{ Name: 'LoadBalancer', Value: 'app/web/91ed53c2' }],
        [
          { Name: 'TargetGroup', Value: 'targetgroup/web-tg/c11b0633' },
          { Name: 'LoadBalancer', Value: 'app/web/91ed53c2' },
        ],
      ]);
    });
  });

  describe('resource map', () => {
    it('should join listeners, rules, target groups and the health of their targets', async () => {
      // Arrange
      mockLoadBalancer('application');
      elbv2Mock.on(DescribeListenersCommand).resolves({
        Listeners: [{ ListenerArn: LISTENER_ARN, Protocol: 'HTTP', Port: 80 }],
      });
      elbv2Mock.on(DescribeRulesCommand).resolves({
        Rules: [
          {
            RuleArn: `${LISTENER_ARN.replace(':listener/', ':listener-rule/')}/96b4d072`,
            Priority: 'default',
            IsDefault: true,
            Actions: [{ Type: 'forward', TargetGroupArn: TG_ARN }],
          },
        ],
      });
      elbv2Mock.on(DescribeTagsCommand).resolves({});
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({
        TargetGroups: [
          {
            TargetGroupArn: TG_ARN,
            TargetGroupName: 'web-tg',
            TargetType: 'ip',
            Protocol: 'HTTP',
            Port: 80,
          },
        ],
      });
      elbv2Mock.on(DescribeTargetHealthCommand).resolves({
        TargetHealthDescriptions: [
          {
            Target: { Id: '172.31.0.201', Port: 80 },
            TargetHealth: { State: 'unhealthy', Description: 'Request timed out' },
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/elbv2/web/resource-map');

      // Assert
      expect(response.body).toMatchObject({
        resourceMap: {
          listeners: [
            {
              listenerId: 'be79804c',
              rules: [
                {
                  isDefault: true,
                  actions: [{ type: 'forward', targetGroups: [{ arn: TG_ARN, name: 'web-tg' }] }],
                },
              ],
            },
          ],
          targetGroups: [
            {
              name: 'web-tg',
              targets: [
                {
                  id: '172.31.0.201',
                  port: 80,
                  state: 'unhealthy',
                  description: 'Request timed out',
                },
              ],
            },
          ],
        },
      });
    });
  });
});
