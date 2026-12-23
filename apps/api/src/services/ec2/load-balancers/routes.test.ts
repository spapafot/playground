import { DescribeInstancesCommand, DescribeSubnetsCommand, EC2Client } from '@aws-sdk/client-ec2';
import {
  AttachLoadBalancerToSubnetsCommand,
  ApplySecurityGroupsToLoadBalancerCommand,
  ConfigureHealthCheckCommand,
  CreateLoadBalancerCommand as CreateClassicCommand,
  DeleteLoadBalancerCommand as DeleteClassicCommand,
  DescribeInstanceHealthCommand,
  DescribeLoadBalancersCommand as DescribeClassicCommand,
  DetachLoadBalancerFromSubnetsCommand,
  ElasticLoadBalancingClient,
  ElasticLoadBalancingServiceException,
  ModifyLoadBalancerAttributesCommand as ModifyClassicAttributesCommand,
  RegisterInstancesWithLoadBalancerCommand,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  AddTagsCommand,
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  CreateRuleCommand,
  DeleteListenerCommand,
  DeleteLoadBalancerCommand,
  DescribeListenersCommand,
  DescribeLoadBalancersCommand,
  DescribeRulesCommand,
  DescribeTagsCommand,
  ElasticLoadBalancingV2Client,
  ElasticLoadBalancingV2ServiceException,
  type LoadBalancer,
  ModifyLoadBalancerAttributesCommand,
  RemoveTagsCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createLoadBalancersRoutes } from './routes.js';

const ALB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web/91ed53c2';
const TG_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/web-tg/c11b0633';
const LISTENER_ARN = `${ALB_ARN.replace(':loadbalancer/', ':listener/')}/be79804c`;
const RULE_ARN = `${ALB_ARN.replace(':loadbalancer/', ':listener-rule/')}/be79804c/c4c03042`;
const DEFAULT_RULE_ARN = `${ALB_ARN.replace(':loadbalancer/', ':listener-rule/')}/be79804c/96b4d072`;
const SUBNET_A = 'subnet-00000000000000007';
const SUBNET_B = 'subnet-00000000000000009';
const GROUP_ID = 'sg-0000000000000000d';
const FORWARD = { type: 'forward', targetGroups: [{ arn: TG_ARN }] };
const CREATED_TIME = new Date('2026-11-15T12:26:39.251Z');

const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const classicMock = mockClient(ElasticLoadBalancingClient);
const ec2Mock = mockClient(EC2Client);
const routes = createLoadBalancersRoutes(createTestContext());

function application(overrides: Partial<LoadBalancer> = {}): LoadBalancer {
  return {
    LoadBalancerArn: ALB_ARN,
    LoadBalancerName: 'web',
    DNSName: '127.0.0.1:41139',
    CanonicalHostedZoneId: 'Z35SXDOTRQ7X7K',
    CreatedTime: CREATED_TIME,
    Scheme: 'internet-facing',
    VpcId: 'vpc-00000000000000001',
    State: { Code: 'active' },
    Type: 'application',
    AvailabilityZones: [
      { ZoneName: 'us-east-1a', SubnetId: SUBNET_A },
      { ZoneName: 'us-east-1b', SubnetId: SUBNET_B },
    ],
    SecurityGroups: [GROUP_ID],
    IpAddressType: 'ipv4',
    ...overrides,
  };
}

function elbv2Error(name: string, message: string) {
  return new ElasticLoadBalancingV2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

function classicError(name: string, message: string) {
  return new ElasticLoadBalancingServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  elbv2Mock.reset();
  classicMock.reset();
  ec2Mock.reset();
  // Every create looks its name up first
  elbv2Mock
    .on(DescribeLoadBalancersCommand)
    .rejects(elbv2Error('LoadBalancerNotFoundException', 'Load balancers not found'));
});

describe('load balancer routes', () => {
  describe('GET /', () => {
    it('should list Application and Classic load balancers by name', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
      classicMock.on(DescribeClassicCommand).resolves({
        LoadBalancerDescriptions: [
          {
            LoadBalancerName: 'old',
            DNSName: '127.0.0.1:35649',
            Subnets: [SUBNET_B],
            AvailabilityZones: ['us-east-1b'],
            VPCId: 'vpc-00000000000000001',
            SecurityGroups: [GROUP_ID],
            CreatedTime: CREATED_TIME,
            Scheme: 'internet-facing',
          },
        ],
      });
      ec2Mock.on(DescribeSubnetsCommand).resolves({
        Subnets: [{ SubnetId: SUBNET_B, AvailabilityZone: 'us-east-1b' }],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        loadBalancers: [
          {
            name: 'old',
            arn: null,
            type: 'classic',
            state: null,
            stateReason: null,
            scheme: 'internet-facing',
            ipAddressType: null,
            vpcId: 'vpc-00000000000000001',
            availabilityZones: [{ zoneName: 'us-east-1b', subnetId: SUBNET_B }],
            securityGroups: [GROUP_ID],
            dnsName: '127.0.0.1:35649',
            hostedZoneId: null,
            createdTime: CREATED_TIME.toISOString(),
          },
          expect.objectContaining({
            name: 'web',
            arn: ALB_ARN,
            type: 'application',
            state: 'active',
          }),
        ],
      });
    });
  });

  describe('POST /', () => {
    it('should create an Application Load Balancer and its forwarding listener', async () => {
      // Arrange
      elbv2Mock
        .on(CreateLoadBalancerCommand)
        .resolves({ LoadBalancers: [application({ State: { Code: 'provisioning' } })] });
      elbv2Mock.on(CreateListenerCommand).resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'web',
        type: 'application',
        scheme: 'internal',
        subnetIds: [SUBNET_A, SUBNET_B],
        securityGroupIds: [GROUP_ID],
        listeners: [{ protocol: 'HTTP', port: 80, action: FORWARD }],
        tags: [{ key: 'env', value: 'dev' }],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(elbv2Mock.commandCalls(CreateLoadBalancerCommand)[0]?.args[0].input).toEqual({
        Name: 'web',
        Type: 'application',
        Scheme: 'internal',
        IpAddressType: 'ipv4',
        Subnets: [SUBNET_A, SUBNET_B],
        SecurityGroups: [GROUP_ID],
        Tags: [{ Key: 'env', Value: 'dev' }],
      });
      expect(elbv2Mock.commandCalls(CreateListenerCommand)[0]?.args[0].input).toEqual({
        LoadBalancerArn: ALB_ARN,
        Protocol: 'HTTP',
        Port: 80,
        DefaultActions: [{ Type: 'forward', TargetGroupArn: TG_ARN }],
      });
    });

    it('should create a Gateway Load Balancer listener without a protocol or port', async () => {
      // Arrange
      const gatewayArn = ALB_ARN.replace('/app/', '/gwy/');
      elbv2Mock.on(CreateLoadBalancerCommand).resolves({
        LoadBalancers: [application({ LoadBalancerArn: gatewayArn, Type: 'gateway' })],
      });
      elbv2Mock.on(CreateListenerCommand).resolves({ Listeners: [{}] });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'appliances',
        type: 'gateway',
        scheme: 'internet-facing',
        subnetIds: [SUBNET_A],
        securityGroupIds: [GROUP_ID],
        listeners: [{ action: FORWARD }],
      });

      // Assert
      expect(response.status).toBe(201);
      const createInput = elbv2Mock.commandCalls(CreateLoadBalancerCommand)[0]?.args[0].input;
      expect(createInput?.Scheme).toBeUndefined();
      expect(createInput?.SecurityGroups).toBeUndefined();
      expect(elbv2Mock.commandCalls(CreateListenerCommand)[0]?.args[0].input).toEqual({
        LoadBalancerArn: gatewayArn,
        Protocol: undefined,
        Port: undefined,
        DefaultActions: [{ Type: 'forward', TargetGroupArn: TG_ARN }],
      });
    });

    it('should refuse a name that ends with a hyphen', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'web-',
        type: 'network',
        subnetIds: [SUBNET_A],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(elbv2Mock.commandCalls(CreateLoadBalancerCommand)).toHaveLength(0);
    });

    it('should answer 409 for a duplicate name', async () => {
      // Arrange
      elbv2Mock
        .on(CreateLoadBalancerCommand)
        .rejects(elbv2Error('DuplicateLoadBalancerNameException', 'A load balancer exists'));

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'web',
        type: 'network',
        subnetIds: [SUBNET_A],
      });

      // Assert
      expect(response.status).toBe(409);
    });

    // The emulator answers CreateLoadBalancer with the existing load balancer when the settings
    // match, so the listener would go to that one and a clean-up would delete it
    it.each([
      ['application', 'accepted'],
      ['application', 'refused'],
      ['network', 'accepted'],
      ['network', 'refused'],
      ['gateway', 'refused'],
    ])(
      'should leave an existing %s load balancer alone when its new listener would be %s',
      async (type, listenerResult) => {
        // Arrange
        elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
        elbv2Mock.on(CreateLoadBalancerCommand).resolves({ LoadBalancers: [application()] });
        const listener = elbv2Mock.on(CreateListenerCommand);
        if (listenerResult === 'accepted') listener.resolves({ Listeners: [{}] });
        else listener.rejects(elbv2Error('DuplicateListenerException', 'The port is taken'));

        // Act
        const response = await callRoutes(routes, '/', 'POST', {
          name: 'web',
          type,
          subnetIds: [SUBNET_A, SUBNET_B],
          listeners: [
            type === 'gateway'
              ? { action: FORWARD }
              : { protocol: type === 'network' ? 'TCP' : 'HTTP', port: 80, action: FORWARD },
          ],
        });

        // Assert
        expect(response).toMatchObject({
          status: 409,
          body: {
            error: {
              code: 'DuplicateLoadBalancerName',
              message: "A load balancer named 'web' already exists. Enter another name.",
            },
          },
        });
        expect(elbv2Mock.commandCalls(CreateLoadBalancerCommand)).toHaveLength(0);
        expect(elbv2Mock.commandCalls(CreateListenerCommand)).toHaveLength(0);
        expect(elbv2Mock.commandCalls(DeleteLoadBalancerCommand)).toHaveLength(0);
      },
    );
  });

  describe('Application, Network and Gateway load balancer routes', () => {
    it('should answer 404 for a missing load balancer', async () => {
      // Arrange
      elbv2Mock
        .on(DescribeLoadBalancersCommand)
        .rejects(elbv2Error('LoadBalancerNotFoundException', "Load balancers '[web]' not found"));

      // Act
      const response = await callRoutes(routes, '/elbv2/web');

      // Assert
      expect(response.status).toBe(404);
    });

    it('should delete a listener found by the last segment of its ARN', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
      elbv2Mock
        .on(DescribeListenersCommand)
        .resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });
      elbv2Mock.on(DeleteListenerCommand).resolves({});

      // Act
      const deleted = await callRoutes(routes, '/elbv2/web/listeners/be79804c', 'DELETE');
      const missing = await callRoutes(routes, '/elbv2/web/listeners/0abc', 'DELETE');

      // Assert
      expect(deleted.status).toBe(204);
      expect(elbv2Mock.commandCalls(DeleteListenerCommand)[0]?.args[0].input).toEqual({
        ListenerArn: LISTENER_ARN,
      });
      expect(missing.status).toBe(404);
    });

    it('should list rules in priority order with the default rule last', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
      elbv2Mock
        .on(DescribeListenersCommand)
        .resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });
      elbv2Mock.on(DescribeRulesCommand).resolves({
        Rules: [
          {
            RuleArn: DEFAULT_RULE_ARN,
            Priority: 'default',
            IsDefault: true,
            Conditions: [],
            Actions: [{ Type: 'forward', TargetGroupArn: TG_ARN }],
          },
          {
            RuleArn: RULE_ARN,
            Priority: '10',
            IsDefault: false,
            Conditions: [
              {
                Field: 'path-pattern',
                Values: ['/api/*'],
                PathPatternConfig: { Values: ['/api/*'] },
              },
            ],
            Actions: [
              {
                Type: 'fixed-response',
                FixedResponseConfig: { StatusCode: '404', ContentType: 'text/plain' },
              },
            ],
          },
        ],
      });
      elbv2Mock.on(DescribeTagsCommand).resolves({
        TagDescriptions: [{ ResourceArn: RULE_ARN, Tags: [{ Key: 'Name', Value: 'api' }] }],
      });

      // Act
      const response = await callRoutes(routes, '/elbv2/web/listeners/be79804c/rules');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        rules: [
          {
            ruleId: 'c4c03042',
            arn: RULE_ARN,
            name: 'api',
            priority: '10',
            isDefault: false,
            conditions: [
              {
                field: 'path-pattern',
                values: ['/api/*'],
                queryStrings: [],
                headerName: null,
                isRegex: false,
              },
            ],
            transforms: [],
            actions: [
              {
                type: 'fixed-response',
                targetGroups: [],
                stickinessSeconds: null,
                redirect: null,
                fixedResponse: { statusCode: '404', contentType: 'text/plain', messageBody: null },
              },
            ],
          },
          {
            ruleId: '96b4d072',
            arn: DEFAULT_RULE_ARN,
            name: null,
            priority: 'default',
            isDefault: true,
            conditions: [],
            transforms: [],
            actions: [
              {
                type: 'forward',
                targetGroups: [{ arn: TG_ARN, name: 'web-tg', weight: null }],
                stickinessSeconds: null,
                redirect: null,
                fixedResponse: null,
              },
            ],
          },
        ],
      });
    });

    it('should create a path-pattern rule that forwards to a target group', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
      elbv2Mock
        .on(DescribeListenersCommand)
        .resolves({ Listeners: [{ ListenerArn: LISTENER_ARN }] });
      elbv2Mock.on(CreateRuleCommand).resolves({ Rules: [{ RuleArn: RULE_ARN, Priority: '10' }] });

      // Act
      const response = await callRoutes(routes, '/elbv2/web/listeners/be79804c/rules', 'POST', {
        priority: 10,
        conditions: [{ field: 'path-pattern', values: ['/api/*'] }],
        action: FORWARD,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(elbv2Mock.commandCalls(CreateRuleCommand)[0]?.args[0].input).toEqual({
        ListenerArn: LISTENER_ARN,
        Priority: 10,
        Conditions: [{ Field: 'path-pattern', PathPatternConfig: { Values: ['/api/*'] } }],
        Actions: [{ Type: 'forward', TargetGroupArn: TG_ARN }],
      });
    });

    it('should refuse a tag with characters that load balancing does not accept', async () => {
      // Act
      const response = await callRoutes(routes, '/elbv2/web/tags', 'PUT', {
        tags: [{ key: 'env', value: '<b>' }],
      });

      // Assert
      expect(response.body).toMatchObject({
        error: {
          message: 'tags.0.value: Use only letters, numbers, spaces and + - = . _ : / @.',
        },
      });
      expect(elbv2Mock.commandCalls(AddTagsCommand)).toHaveLength(0);
    });

    it('should send only the changed tags', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
      elbv2Mock.on(DescribeTagsCommand).resolves({
        TagDescriptions: [
          {
            ResourceArn: ALB_ARN,
            Tags: [
              { Key: 'keep', Value: 'same' },
              { Key: 'drop', Value: 'x' },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/elbv2/web/tags', 'PUT', {
        tags: [
          { key: 'keep', value: 'same' },
          { key: 'new', value: 'y' },
        ],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(elbv2Mock.commandCalls(RemoveTagsCommand)[0]?.args[0].input).toEqual({
        ResourceArns: [ALB_ARN],
        TagKeys: ['drop'],
      });
      expect(elbv2Mock.commandCalls(AddTagsCommand)[0]?.args[0].input).toEqual({
        ResourceArns: [ALB_ARN],
        Tags: [{ Key: 'new', Value: 'y' }],
      });
    });

    it('should modify the given attributes', async () => {
      // Arrange
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [application()] });
      elbv2Mock.on(ModifyLoadBalancerAttributesCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/elbv2/web/attributes', 'PUT', {
        attributes: [{ key: 'deletion_protection.enabled', value: 'true' }],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(elbv2Mock.commandCalls(ModifyLoadBalancerAttributesCommand)[0]?.args[0].input).toEqual(
        {
          LoadBalancerArn: ALB_ARN,
          Attributes: [{ Key: 'deletion_protection.enabled', Value: 'true' }],
        },
      );
    });
  });

  describe('Classic load balancer routes', () => {
    const classicBody = {
      name: 'old',
      scheme: 'internal',
      subnetIds: [SUBNET_A],
      securityGroupIds: [GROUP_ID],
      listeners: [{ protocol: 'HTTP', port: 80, instanceProtocol: 'HTTP', instancePort: 8080 }],
      healthCheck: {
        target: 'HTTP:8080/index.html',
        interval: 5,
        timeout: 2,
        unhealthyThreshold: 2,
        healthyThreshold: 10,
      },
      instanceIds: ['i-00000000000000023'],
      attributes: {
        crossZoneLoadBalancing: true,
        connectionDraining: { enabled: true, timeout: 300 },
      },
      tags: [],
    };

    it('should create a Classic Load Balancer with its health check, attributes and instances', async () => {
      // Arrange
      classicMock.on(CreateClassicCommand).resolves({ DNSName: '127.0.0.1:35649' });
      classicMock.on(ConfigureHealthCheckCommand).resolves({});
      classicMock.on(ModifyClassicAttributesCommand).resolves({});
      classicMock.on(RegisterInstancesWithLoadBalancerCommand).resolves({});
      classicMock
        .on(DescribeClassicCommand)
        .rejectsOnce(classicError('AccessPointNotFoundException', 'There is no such load balancer'))
        .resolves({ LoadBalancerDescriptions: [{ LoadBalancerName: 'old', Scheme: 'internal' }] });

      // Act
      const response = await callRoutes(routes, '/classic', 'POST', classicBody);

      // Assert
      expect(response.status).toBe(201);
      expect(classicMock.commandCalls(CreateClassicCommand)[0]?.args[0].input).toEqual({
        LoadBalancerName: 'old',
        Scheme: 'internal',
        Subnets: [SUBNET_A],
        SecurityGroups: [GROUP_ID],
        Listeners: [
          { Protocol: 'HTTP', LoadBalancerPort: 80, InstanceProtocol: 'HTTP', InstancePort: 8080 },
        ],
        Tags: undefined,
      });
      expect(classicMock.commandCalls(ConfigureHealthCheckCommand)[0]?.args[0].input).toEqual({
        LoadBalancerName: 'old',
        HealthCheck: {
          Target: 'HTTP:8080/index.html',
          Interval: 5,
          Timeout: 2,
          UnhealthyThreshold: 2,
          HealthyThreshold: 10,
        },
      });
      expect(
        classicMock.commandCalls(ModifyClassicAttributesCommand)[0]?.args[0].input
          .LoadBalancerAttributes,
      ).toEqual({
        CrossZoneLoadBalancing: { Enabled: true },
        ConnectionDraining: { Enabled: true, Timeout: 300 },
        ConnectionSettings: undefined,
      });
      expect(
        classicMock.commandCalls(RegisterInstancesWithLoadBalancerCommand)[0]?.args[0].input,
      ).toEqual({ LoadBalancerName: 'old', Instances: [{ InstanceId: 'i-00000000000000023' }] });
    });

    it('should leave an existing Classic Load Balancer alone when its name is typed again', async () => {
      // Arrange
      classicMock.on(DescribeClassicCommand).resolves({
        LoadBalancerDescriptions: [{ LoadBalancerName: 'old', Scheme: 'internal' }],
      });
      classicMock.on(CreateClassicCommand).resolves({ DNSName: '127.0.0.1:35649' });
      classicMock
        .on(ConfigureHealthCheckCommand)
        .rejects(classicError('ValidationError', 'HealthCheck is not valid'));

      // Act
      const response = await callRoutes(routes, '/classic', 'POST', classicBody);

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'DuplicateLoadBalancerName' } },
      });
      expect(classicMock.commandCalls(CreateClassicCommand)).toHaveLength(0);
      expect(classicMock.commandCalls(DeleteClassicCommand)).toHaveLength(0);
    });

    it('should refuse a health check timeout that is not less than the interval', async () => {
      // Act
      const response = await callRoutes(routes, '/classic', 'POST', {
        ...classicBody,
        healthCheck: { ...classicBody.healthCheck, timeout: 5, interval: 5 },
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should attach the new zones first and detach a subnet before its replacement', async () => {
      // Arrange
      const [kept, replaced, replacement, added] = ['a', 'b', 'c', 'd'].map(
        (digit) => `subnet-0000000000000000${digit}`,
      ) as [string, string, string, string];
      classicMock.on(DescribeClassicCommand).resolves({
        LoadBalancerDescriptions: [{ LoadBalancerName: 'old', Subnets: [kept, replaced] }],
      });
      ec2Mock.on(DescribeSubnetsCommand).resolves({
        Subnets: [
          { SubnetId: replaced, AvailabilityZone: 'us-east-1b' },
          { SubnetId: replacement, AvailabilityZone: 'us-east-1b' },
          { SubnetId: added, AvailabilityZone: 'us-east-1c' },
        ],
      });
      classicMock.on(AttachLoadBalancerToSubnetsCommand).resolves({});
      classicMock.on(DetachLoadBalancerFromSubnetsCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/classic/old/subnets', 'PATCH', {
        addedSubnetIds: [replacement, added],
        removedSubnetIds: [replaced],
      });

      // Assert
      expect(response.status).toBe(204);
      const changes = classicMock.calls().slice(1);
      expect(changes.map((call) => call.args[0].input)).toEqual([
        { LoadBalancerName: 'old', Subnets: [added] },
        { LoadBalancerName: 'old', Subnets: [replaced] },
        { LoadBalancerName: 'old', Subnets: [replacement] },
      ]);
    });

    it('should add and remove security groups and keep the others', async () => {
      // Arrange
      classicMock.on(DescribeClassicCommand).resolves({
        LoadBalancerDescriptions: [
          { LoadBalancerName: 'old', SecurityGroups: ['sg-0a', 'sg-0b', 'sg-0c'] },
        ],
      });
      classicMock.on(ApplySecurityGroupsToLoadBalancerCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/classic/old/security-groups', 'PATCH', {
        addedGroupIds: ['sg-0d'],
        removedGroupIds: ['sg-0a'],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        classicMock.commandCalls(ApplySecurityGroupsToLoadBalancerCommand)[0]?.args[0].input,
      ).toEqual({ LoadBalancerName: 'old', SecurityGroups: ['sg-0b', 'sg-0c', 'sg-0d'] });
    });

    it('should send the current health check along with the changed setting', async () => {
      // Arrange
      const healthCheck = {
        Target: 'TCP:80',
        Interval: 30,
        Timeout: 5,
        UnhealthyThreshold: 2,
        HealthyThreshold: 10,
      };
      classicMock.on(DescribeClassicCommand).resolves({
        LoadBalancerDescriptions: [{ LoadBalancerName: 'old', HealthCheck: healthCheck }],
      });
      classicMock.on(ConfigureHealthCheckCommand).resolves({});

      // Act
      const changed = await callRoutes(routes, '/classic/old/health-check', 'PATCH', {
        healthCheck: { healthyThreshold: 3 },
      });
      const refused = await callRoutes(routes, '/classic/old/health-check', 'PATCH', {
        healthCheck: { interval: 5 },
      });

      // Assert
      expect([changed.status, refused.status]).toEqual([204, 400]);
      const calls = classicMock.commandCalls(ConfigureHealthCheckCommand);
      expect(calls.map((call) => call.args[0].input.HealthCheck)).toEqual([
        { ...healthCheck, HealthyThreshold: 3 },
      ]);
    });

    it('should list the instance health', async () => {
      // Arrange
      classicMock.on(DescribeInstanceHealthCommand).resolves({
        InstanceStates: [
          {
            InstanceId: 'i-00000000000000023',
            State: 'OutOfService',
            ReasonCode: 'ELB',
            Description: 'Instance registration is still in progress.',
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/classic/old/instance-health');

      // Assert
      expect(response.body).toEqual({
        instances: [
          {
            instanceId: 'i-00000000000000023',
            state: 'OutOfService',
            reasonCode: 'ELB',
            description: 'Instance registration is still in progress.',
          },
        ],
      });
    });

    it('should answer 404 when deleting a missing Classic Load Balancer', async () => {
      // Arrange
      classicMock
        .on(DescribeClassicCommand)
        .rejects(classicError('AccessPointNotFoundException', 'There is no ACTIVE Load Balancer'));

      // Act
      const response = await callRoutes(routes, '/classic/old', 'DELETE');

      // Assert
      expect(response.status).toBe(404);
      expect(classicMock.commandCalls(DeleteClassicCommand)).toHaveLength(0);
    });
  });

  describe('GET /instances', () => {
    it('should list the instances that can be registered', async () => {
      // Arrange
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          {
            Instances: [
              {
                InstanceId: 'i-00000000000000023',
                State: { Name: 'running' },
                Placement: { AvailabilityZone: 'us-east-1a' },
                SubnetId: SUBNET_A,
                VpcId: 'vpc-00000000000000001',
                PrivateIpAddress: '172.31.0.5',
                SecurityGroups: [{ GroupId: GROUP_ID, GroupName: 'default' }],
                Tags: [{ Key: 'Name', Value: 'web' }],
              },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/instances');

      // Assert
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'instance-state-name', Values: ['pending', 'running', 'stopping', 'stopped'] },
      ]);
      expect(response.body).toEqual({
        instances: [
          expect.objectContaining({
            instanceId: 'i-00000000000000023',
            name: 'web',
            availabilityZone: 'us-east-1a',
            securityGroups: [{ groupId: GROUP_ID, groupName: 'default' }],
          }),
        ],
      });
    });
  });
});
