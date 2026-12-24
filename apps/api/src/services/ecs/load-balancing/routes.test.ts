import {
  CreateServiceCommand,
  DescribeServicesCommand,
  ECSClient,
  UpdateServiceCommand,
} from '@aws-sdk/client-ecs';
import {
  DescribeLoadBalancersCommand as DescribeClassicLoadBalancersCommand,
  ElasticLoadBalancingClient,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  CreateRuleCommand,
  CreateTargetGroupCommand,
  DeleteListenerCommand,
  DeleteLoadBalancerCommand,
  DeleteRuleCommand,
  DeleteTargetGroupCommand,
  DescribeListenersCommand,
  DescribeLoadBalancersCommand,
  DescribeRulesCommand,
  DescribeTargetGroupsCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { GetWebACLForResourceCommand, WAFV2Client } from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  answerServiceAfterCreate,
  callRoute,
  createTestEcsContext,
  ecsError,
  withApiErrors,
} from '../ecs-test-context.js';
import { createServicesRoutes } from '../services/routes.js';

const ecsMock = mockClient(ECSClient);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const elbMock = mockClient(ElasticLoadBalancingClient);
const wafMock = mockClient(WAFV2Client);

const ELB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000';
const TARGET_GROUP = {
  TargetGroupName: 'web',
  TargetGroupArn: `${ELB_ARN}:targetgroup/web/0123456789abcdef`,
  TargetType: 'ip' as const,
};
const LOAD_BALANCER = {
  LoadBalancerName: 'front',
  LoadBalancerArn: `${ELB_ARN}:loadbalancer/app/front/1111111111111111`,
  Type: 'application' as const,
};
const LISTENER = {
  ListenerArn: `${ELB_ARN}:listener/app/front/1111111111111111/2222222222222222`,
  LoadBalancerArn: LOAD_BALANCER.LoadBalancerArn,
  Port: 80,
  Protocol: 'HTTP' as const,
};
const RULE = {
  RuleArn: `${ELB_ARN}:listener-rule/app/front/1111111111111111/2222222222222222/3333333333333333`,
  Priority: '1',
};

const BALANCED_SERVICE = {
  serviceName: 'web',
  status: 'ACTIVE',
  healthCheckGracePeriodSeconds: 30,
  loadBalancers: [
    {
      targetGroupArn: TARGET_GROUP.TargetGroupArn,
      containerName: 'nginx',
      containerPort: 8080,
    },
  ],
};

const SERVICES_PATH = '/clusters/prod/services';
const SERVICE_PATH = `${SERVICES_PATH}/web`;
const CREATE_BODY = {
  serviceName: 'web',
  taskDefinition: 'web:1',
  desiredCount: 1,
  launchType: 'FARGATE',
  deployment: {
    minimumHealthyPercent: 100,
    maximumPercent: 200,
    circuitBreaker: { enable: true, rollback: true },
  },
  network: { subnets: ['subnet-1'], assignPublicIp: true },
};
const NEW_EVERYTHING = {
  type: 'application',
  containerName: 'nginx',
  containerPort: 8080,
  healthCheckGracePeriodSeconds: 30,
  loadBalancer: {
    kind: 'new',
    name: 'front',
    subnetIds: ['subnet-1', 'subnet-2'],
    securityGroupIds: ['sg-1'],
  },
  listener: { kind: 'new', port: 80 },
  targetGroup: { kind: 'new', name: 'web', vpcId: 'vpc-1', healthCheckPath: '/health' },
};
const NEW_GROUP_ON_EXISTING_LISTENER = {
  ...NEW_EVERYTHING,
  loadBalancer: { kind: 'existing', name: 'front' },
  listener: { kind: 'existing', listenerId: '2222222222222222' },
  targetGroup: {
    kind: 'new',
    name: 'web',
    vpcId: 'vpc-1',
    healthCheckPath: '/',
    rule: { pathPattern: '/api/*', priority: 5 },
  },
};
const EXISTING_EVERYTHING = {
  ...NEW_EVERYTHING,
  loadBalancer: { kind: 'existing', name: 'front' },
  listener: { kind: 'existing', listenerId: '2222222222222222' },
  targetGroup: { kind: 'existing', name: 'web' },
};

function routes() {
  return withApiErrors(createServicesRoutes(createTestEcsContext()));
}

/** Target groups and load balancers answer as they would before and after their create. */
function mockEmptyAccount(): void {
  let hasTargetGroup = false;
  let hasLoadBalancer = false;
  elbv2Mock.on(DescribeTargetGroupsCommand).callsFake(() => ({
    TargetGroups: hasTargetGroup ? [TARGET_GROUP] : [],
  }));
  elbv2Mock.on(DescribeLoadBalancersCommand).callsFake(() => ({
    LoadBalancers: hasLoadBalancer ? [LOAD_BALANCER] : [],
  }));
  elbv2Mock.on(CreateTargetGroupCommand).callsFake(() => {
    hasTargetGroup = true;
    return { TargetGroups: [TARGET_GROUP] };
  });
  elbv2Mock.on(CreateLoadBalancerCommand).callsFake(() => {
    hasLoadBalancer = true;
    return { LoadBalancers: [LOAD_BALANCER] };
  });
}

function mockExistingLoadBalancer(targetGroups: (typeof TARGET_GROUP)[]): void {
  elbv2Mock.on(DescribeListenersCommand).resolves({ Listeners: [LISTENER] });
  elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: targetGroups });
  elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [LOAD_BALANCER] });
}

function mockExistingService(): void {
  ecsMock.on(DescribeServicesCommand).resolves({ services: [BALANCED_SERVICE] });
}

describe('ECS service load balancing', () => {
  beforeEach(() => {
    ecsMock.reset();
    elbv2Mock.reset();
    elbMock.reset();
    wafMock.reset();
    wafMock.on(GetWebACLForResourceCommand).resolves({});
    elbMock.on(DescribeClassicLoadBalancersCommand).resolves({ LoadBalancerDescriptions: [] });
    // A new load balancer has no listener before the create
    elbv2Mock.on(DescribeListenersCommand).callsFake(() => ({
      Listeners: elbv2Mock.commandCalls(CreateListenerCommand).length > 0 ? [LISTENER] : [],
    }));
    elbv2Mock.on(CreateTargetGroupCommand).resolves({ TargetGroups: [TARGET_GROUP] });
    elbv2Mock.on(CreateListenerCommand).resolves({ Listeners: [LISTENER] });
    elbv2Mock.on(CreateRuleCommand).resolves({ Rules: [RULE] });
    elbv2Mock.on(DescribeRulesCommand).resolves({ Rules: [RULE] });
    answerServiceAfterCreate(ecsMock, BALANCED_SERVICE);
  });

  it('should create the target group, load balancer and listener before the service', async () => {
    // Arrange
    mockEmptyAccount();

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_EVERYTHING,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(elbv2Mock.commandCalls(CreateTargetGroupCommand)[0]?.args[0].input).toMatchObject({
      Name: 'web',
      TargetType: 'ip',
      Protocol: 'HTTP',
      Port: 8080,
      VpcId: 'vpc-1',
      HealthCheckPath: '/health',
    });
    expect(elbv2Mock.commandCalls(CreateLoadBalancerCommand)[0]?.args[0].input).toMatchObject({
      Name: 'front',
      Type: 'application',
      Subnets: ['subnet-1', 'subnet-2'],
      SecurityGroups: ['sg-1'],
    });
    expect(elbv2Mock.commandCalls(CreateListenerCommand)[0]?.args[0].input).toMatchObject({
      Protocol: 'HTTP',
      Port: 80,
      DefaultActions: [{ Type: 'forward', TargetGroupArn: TARGET_GROUP.TargetGroupArn }],
    });
    expect(ecsMock.commandCalls(CreateServiceCommand)[0]?.args[0].input).toMatchObject({
      healthCheckGracePeriodSeconds: 30,
      loadBalancers: [
        {
          targetGroupArn: TARGET_GROUP.TargetGroupArn,
          containerName: 'nginx',
          containerPort: 8080,
        },
      ],
    });
  });

  it('should answer the load balancers and the grace period of a service', async () => {
    // Arrange
    mockExistingService();

    // Act
    const response = await callRoute(routes(), SERVICE_PATH);

    // Assert
    expect(response.body).toMatchObject({
      service: {
        healthCheckGracePeriodSeconds: 30,
        loadBalancers: [{ targetGroupName: 'web', containerName: 'nginx', containerPort: 8080 }],
      },
    });
  });

  it('should delete everything it created when ECS refuses the service', async () => {
    // Arrange
    mockEmptyAccount();
    ecsMock.on(CreateServiceCommand).rejects(ecsError('InvalidParameterException', 'No.'));

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_EVERYTHING,
    });

    // Assert
    expect(response).toMatchObject({ status: 400, body: { error: { message: 'No.' } } });
    expect(elbv2Mock.commandCalls(DeleteListenerCommand)).toHaveLength(1);
    expect(elbv2Mock.commandCalls(DeleteLoadBalancerCommand)).toHaveLength(1);
    expect(elbv2Mock.commandCalls(DeleteTargetGroupCommand)).toHaveLength(1);
  });

  it('should delete the new target group when its load balancer is refused', async () => {
    // Arrange
    mockEmptyAccount();
    elbv2Mock.on(CreateLoadBalancerCommand).rejects(ecsError('InvalidSubnet', 'Two zones.'));

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_EVERYTHING,
    });

    // Assert
    expect(response).toMatchObject({ status: 400, body: { error: { message: 'Two zones.' } } });
    expect(elbv2Mock.commandCalls(DeleteTargetGroupCommand)).toHaveLength(1);
    expect(elbv2Mock.commandCalls(DeleteLoadBalancerCommand)).toHaveLength(0);
    expect(ecsMock.commandCalls(CreateServiceCommand)).toHaveLength(0);
  });

  it('should send a path of an existing listener to a new target group', async () => {
    // Arrange
    mockExistingLoadBalancer([]);

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_GROUP_ON_EXISTING_LISTENER,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(elbv2Mock.commandCalls(CreateListenerCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(CreateRuleCommand)[0]?.args[0].input).toMatchObject({
      ListenerArn: LISTENER.ListenerArn,
      Priority: 5,
      Conditions: [{ Field: 'path-pattern', PathPatternConfig: { Values: ['/api/*'] } }],
    });
  });

  it('should delete the new rule when ECS refuses the service', async () => {
    // Arrange
    mockExistingLoadBalancer([]);
    elbv2Mock.on(CreateTargetGroupCommand).callsFake(() => {
      mockExistingLoadBalancer([TARGET_GROUP]);
      return { TargetGroups: [TARGET_GROUP] };
    });
    ecsMock.on(CreateServiceCommand).rejects(ecsError('InvalidParameterException', 'No.'));

    // Act
    await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_GROUP_ON_EXISTING_LISTENER,
    });

    // Assert
    expect(elbv2Mock.commandCalls(DeleteRuleCommand)).toHaveLength(1);
    expect(elbv2Mock.commandCalls(DeleteTargetGroupCommand)).toHaveLength(1);
    expect(elbv2Mock.commandCalls(DeleteLoadBalancerCommand)).toHaveLength(0);
  });

  it('should answer 409 and create nothing when the target group name is taken', async () => {
    // Arrange
    mockExistingLoadBalancer([TARGET_GROUP]);

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_EVERYTHING,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(elbv2Mock.commandCalls(CreateTargetGroupCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(DeleteTargetGroupCommand)).toHaveLength(0);
  });

  it('should answer 409 and keep a load balancer whose name is taken', async () => {
    // Arrange
    mockExistingLoadBalancer([]);

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: NEW_EVERYTHING,
    });

    // Assert
    expect(response.status).toBe(409);
    expect(elbv2Mock.commandCalls(DeleteLoadBalancerCommand)).toHaveLength(0);
  });

  it('should answer 409 and keep the listener whose port is taken', async () => {
    // Arrange: ELB answers a repeated create with the listener that exists
    mockExistingLoadBalancer([TARGET_GROUP]);
    ecsMock.on(CreateServiceCommand).rejects(ecsError('InvalidParameterException', 'No.'));

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing: { ...EXISTING_EVERYTHING, listener: { kind: 'new', port: LISTENER.Port } },
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'DuplicateListenerException' } },
    });
    expect(elbv2Mock.commandCalls(CreateListenerCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(DeleteListenerCommand)).toHaveLength(0);
  });

  it('should use an existing target group without creating anything', async () => {
    // Arrange
    mockExistingService();
    mockExistingLoadBalancer([TARGET_GROUP]);

    // Act
    const response = await callRoute(routes(), SERVICE_PATH, 'PATCH', {
      loadBalancing: EXISTING_EVERYTHING,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(elbv2Mock.commandCalls(CreateTargetGroupCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(CreateRuleCommand)).toHaveLength(0);
    expect(ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input).toMatchObject({
      loadBalancers: [{ targetGroupArn: TARGET_GROUP.TargetGroupArn }],
    });
  });

  it('should send an empty list when an update turns load balancing off', async () => {
    // Arrange
    mockExistingService();

    // Act
    await callRoute(routes(), SERVICE_PATH, 'PATCH', { loadBalancing: null });

    // Assert
    expect(ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input.loadBalancers).toEqual([]);
  });

  it('should leave the load balancers alone when an update does not name them', async () => {
    // Arrange
    mockExistingService();

    // Act
    await callRoute(routes(), SERVICE_PATH, 'PATCH', { desiredCount: 2 });

    // Assert
    expect(
      ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input.loadBalancers,
    ).toBeUndefined();
  });

  it.each([
    [
      'a new load balancer with an existing listener',
      { ...NEW_EVERYTHING, listener: { kind: 'existing', listenerId: '2222' } },
    ],
    [
      'a new target group on an existing listener without a rule',
      {
        ...NEW_GROUP_ON_EXISTING_LISTENER,
        targetGroup: { ...NEW_GROUP_ON_EXISTING_LISTENER.targetGroup, rule: undefined },
      },
    ],
    [
      'a rule on a Network Load Balancer listener',
      { ...NEW_GROUP_ON_EXISTING_LISTENER, type: 'network' },
    ],
    ['a grace period below 0', { ...NEW_EVERYTHING, healthCheckGracePeriodSeconds: -1 }],
  ])('should answer 400 for %s', async (_case, loadBalancing) => {
    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      loadBalancing,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(elbv2Mock.calls()).toHaveLength(0);
  });
});
