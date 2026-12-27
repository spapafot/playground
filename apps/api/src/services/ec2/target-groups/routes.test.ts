import {
  CreateTargetGroupCommand,
  DeleteTargetGroupCommand,
  DescribeTargetGroupsCommand,
  DescribeTargetHealthCommand,
  DeregisterTargetsCommand,
  ElasticLoadBalancingV2Client,
  ElasticLoadBalancingV2ServiceException,
  ModifyTargetGroupCommand,
  RegisterTargetsCommand,
  type TargetGroup,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  AddPermissionCommand,
  LambdaClient,
  RemovePermissionCommand,
  ResourceConflictException,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createTargetGroupsRoutes } from './routes.js';

const TG_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/web-tg/c11b0633';
const ALB_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/web/91ed53c2';
const VPC_ID = 'vpc-00000000000000001';
const INSTANCE_ID = 'i-00000000000000023';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:hello';

const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const lambdaMock = mockClient(LambdaClient);
const routes = createTargetGroupsRoutes(createTestContext());

function targetGroup(overrides: Partial<TargetGroup> = {}): TargetGroup {
  return {
    TargetGroupArn: TG_ARN,
    TargetGroupName: 'web-tg',
    Protocol: 'HTTP',
    Port: 80,
    VpcId: VPC_ID,
    HealthCheckProtocol: 'HTTP',
    HealthCheckPort: 'traffic-port',
    HealthCheckEnabled: true,
    HealthCheckIntervalSeconds: 30,
    HealthCheckTimeoutSeconds: 5,
    HealthyThresholdCount: 5,
    UnhealthyThresholdCount: 2,
    HealthCheckPath: '/',
    Matcher: { HttpCode: '200' },
    LoadBalancerArns: [ALB_ARN],
    TargetType: 'instance',
    ProtocolVersion: 'HTTP1',
    IpAddressType: 'ipv4',
    ...overrides,
  };
}

const HEALTH_CHECK = {
  protocol: 'HTTP',
  port: 'traffic-port',
  path: '/health',
  healthyThreshold: 3,
  unhealthyThreshold: 2,
  timeout: 5,
  interval: 30,
  successCodes: '200-299',
};

function elbError(name: string, message: string) {
  return new ElasticLoadBalancingV2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  elbv2Mock.reset();
  lambdaMock.reset();
  // A create looks its name up first
  elbv2Mock
    .on(DescribeTargetGroupsCommand)
    .rejects(elbError('TargetGroupNotFoundException', 'One or more target groups not found'));
});

describe('target group routes', () => {
  it('should list target groups with the names and types of their load balancers', async () => {
    // Arrange
    elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [targetGroup()] });

    // Act
    const response = await callRoutes(routes, '/');

    // Assert
    expect(response.body).toEqual({
      targetGroups: [
        {
          name: 'web-tg',
          arn: TG_ARN,
          targetType: 'instance',
          protocol: 'HTTP',
          port: 80,
          protocolVersion: 'HTTP1',
          ipAddressType: 'ipv4',
          vpcId: VPC_ID,
          targetControlPort: null,
          loadBalancers: [{ arn: ALB_ARN, name: 'web', type: 'application' }],
          healthCheck: {
            enabled: true,
            protocol: 'HTTP',
            port: 'traffic-port',
            path: '/',
            healthyThreshold: 5,
            unhealthyThreshold: 2,
            timeout: 5,
            interval: 30,
            successCodes: '200',
          },
        },
      ],
    });
  });

  it('should create an instance target group and register its pending targets', async () => {
    // Arrange
    elbv2Mock.on(CreateTargetGroupCommand).resolves({ TargetGroups: [targetGroup()] });
    elbv2Mock.on(RegisterTargetsCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'web-tg',
      targetType: 'instance',
      protocol: 'HTTP',
      port: 80,
      protocolVersion: 'HTTP2',
      ipAddressType: 'ipv4',
      vpcId: VPC_ID,
      healthCheck: HEALTH_CHECK,
      tags: [{ key: 'env', value: 'dev' }],
      targets: [{ id: INSTANCE_ID, port: 8080 }],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(elbv2Mock.commandCalls(CreateTargetGroupCommand)[0]?.args[0].input).toEqual({
      Name: 'web-tg',
      TargetType: 'instance',
      Protocol: 'HTTP',
      Port: 80,
      ProtocolVersion: 'HTTP2',
      IpAddressType: 'ipv4',
      VpcId: VPC_ID,
      HealthCheckProtocol: 'HTTP',
      HealthCheckPort: 'traffic-port',
      HealthCheckPath: '/health',
      HealthyThresholdCount: 3,
      UnhealthyThresholdCount: 2,
      HealthCheckTimeoutSeconds: 5,
      Matcher: { HttpCode: '200-299' },
      Tags: [{ Key: 'env', Value: 'dev' }],
    });
    expect(elbv2Mock.commandCalls(RegisterTargetsCommand)[0]?.args[0].input).toEqual({
      TargetGroupArn: TG_ARN,
      Targets: [{ Id: INSTANCE_ID, Port: 8080 }],
    });
  });

  it.each([
    { protocol: 'HTTP', interval: 30, sent: undefined },
    { protocol: 'HTTP', interval: 35, sent: 35 },
    { protocol: 'GENEVE', interval: 30, sent: 30 },
    { protocol: 'GENEVE', interval: 10, sent: undefined },
  ])(
    'should send an interval of $interval seconds for $protocol only when it is not the default',
    async ({ protocol, interval, sent }) => {
      elbv2Mock.on(CreateTargetGroupCommand).resolves({ TargetGroups: [targetGroup()] });

      const response = await callRoutes(routes, '/', 'POST', {
        name: 'web-tg',
        targetType: 'instance',
        protocol,
        port: protocol === 'GENEVE' ? 6081 : 80,
        vpcId: VPC_ID,
        healthCheck: { ...HEALTH_CHECK, interval },
      });

      expect(response.status).toBe(201);
      const input = elbv2Mock.commandCalls(CreateTargetGroupCommand)[0]?.args[0].input;
      expect(input?.HealthCheckIntervalSeconds).toBe(sent);
    },
  );

  it('should create a Lambda target group without a protocol, port or VPC', async () => {
    // Arrange
    elbv2Mock
      .on(CreateTargetGroupCommand)
      .resolves({ TargetGroups: [targetGroup({ TargetType: 'lambda', Protocol: undefined })] });

    // Act
    const response = await callRoutes(routes, '/', 'POST', { name: 'fn', targetType: 'lambda' });

    // Assert
    expect(response.status).toBe(201);
    const input = elbv2Mock.commandCalls(CreateTargetGroupCommand)[0]?.args[0].input;
    expect(input).toMatchObject({ Name: 'fn', TargetType: 'lambda' });
    expect(input?.Protocol).toBeUndefined();
    expect(input?.VpcId).toBeUndefined();
    expect(elbv2Mock.commandCalls(RegisterTargetsCommand)).toHaveLength(0);
  });

  it('should turn the target optimizer on with the port of the control agent', async () => {
    // Arrange
    elbv2Mock
      .on(CreateTargetGroupCommand)
      .resolves({ TargetGroups: [targetGroup({ TargetControlPort: 9000 })] });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'web-tg',
      targetType: 'instance',
      protocol: 'HTTP',
      port: 80,
      vpcId: VPC_ID,
      targetControlPort: 9000,
    });

    // Assert
    expect(response.body).toMatchObject({ targetGroup: { targetControlPort: 9000 } });
    expect(
      elbv2Mock.commandCalls(CreateTargetGroupCommand)[0]?.args[0].input.TargetControlPort,
    ).toBe(9000);
  });

  it('should delete the new target group again when a target is refused', async () => {
    // Arrange
    elbv2Mock.on(CreateTargetGroupCommand).resolves({ TargetGroups: [targetGroup()] });
    elbv2Mock.on(DeleteTargetGroupCommand).resolves({});
    elbv2Mock.on(RegisterTargetsCommand).rejects(
      new ElasticLoadBalancingV2ServiceException({
        name: 'InvalidTargetException',
        message: 'The following targets are not in a running state',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'web-tg',
      targetType: 'instance',
      protocol: 'HTTP',
      port: 80,
      vpcId: VPC_ID,
      targets: [{ id: INSTANCE_ID, port: 80 }],
    });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { message: 'The following targets are not in a running state' } },
    });
    expect(elbv2Mock.commandCalls(DeleteTargetGroupCommand)[0]?.args[0].input).toEqual({
      TargetGroupArn: TG_ARN,
    });
  });

  // The emulator answers CreateTargetGroup with the existing group when the settings match, so the
  // targets would go to that one and a clean-up would delete it
  it.each(['accepted', 'refused'])(
    'should leave an existing target group alone when its new target would be %s',
    async (targetResult) => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [targetGroup()] });
      elbv2Mock.on(CreateTargetGroupCommand).resolves({ TargetGroups: [targetGroup()] });
      elbv2Mock.on(DeleteTargetGroupCommand).resolves({});
      const register = elbv2Mock.on(RegisterTargetsCommand);
      if (targetResult === 'accepted') register.resolves({});
      else register.rejects(elbError('InvalidTargetException', 'The target is not running'));

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        name: 'web-tg',
        targetType: 'instance',
        protocol: 'HTTP',
        port: 80,
        vpcId: VPC_ID,
        targets: [{ id: INSTANCE_ID, port: 80 }],
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: {
          error: {
            code: 'DuplicateTargetGroupName',
            message: "A target group named 'web-tg' already exists. Enter another name.",
          },
        },
      });
      expect(elbv2Mock.commandCalls(CreateTargetGroupCommand)).toHaveLength(0);
      expect(elbv2Mock.commandCalls(RegisterTargetsCommand)).toHaveLength(0);
      expect(elbv2Mock.commandCalls(DeleteTargetGroupCommand)).toHaveLength(0);
    },
  );

  describe('with a Lambda function as the target', () => {
    const lambdaGroup = targetGroup({ TargetType: 'lambda', Protocol: undefined });

    it('should give the target group permission to invoke the function first', async () => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [lambdaGroup] });
      elbv2Mock.on(RegisterTargetsCommand).resolves({});
      lambdaMock.on(AddPermissionCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/web-tg/targets', 'POST', {
        targets: [{ id: FUNCTION_ARN }],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
        FunctionName: FUNCTION_ARN,
        StatementId: 'AWS-ALB_Invoke-targetgroup-web-tg-c11b0633',
        Action: 'lambda:InvokeFunction',
        Principal: 'elasticloadbalancing.amazonaws.com',
        SourceArn: TG_ARN,
      });
      expect(elbv2Mock.commandCalls(RegisterTargetsCommand)[0]?.args[0].input.Targets).toEqual([
        { Id: FUNCTION_ARN },
      ]);
    });

    it('should register a function that has the permission already', async () => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [lambdaGroup] });
      elbv2Mock.on(RegisterTargetsCommand).resolves({});
      lambdaMock.on(AddPermissionCommand).rejects(
        new ResourceConflictException({
          message: 'The statement id provided already exists',
          $metadata: { httpStatusCode: 409 },
        }),
      );

      // Act
      const response = await callRoutes(routes, '/web-tg/targets', 'POST', {
        targets: [{ id: FUNCTION_ARN }],
      });

      // Assert
      expect(response.status).toBe(204);
    });

    it('should take the permission back when the function cannot be registered', async () => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [lambdaGroup] });
      elbv2Mock.on(RegisterTargetsCommand).rejects(
        new ElasticLoadBalancingV2ServiceException({
          name: 'TooManyTargetsException',
          message: 'The maximum number of targets has been reached',
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );
      lambdaMock.on(AddPermissionCommand).resolves({});
      lambdaMock.on(RemovePermissionCommand).resolves({});

      // Act
      const response = await callRoutes(routes, '/web-tg/targets', 'POST', {
        targets: [{ id: FUNCTION_ARN }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(lambdaMock.commandCalls(RemovePermissionCommand)[0]?.args[0].input).toEqual({
        FunctionName: FUNCTION_ARN,
        StatementId: 'AWS-ALB_Invoke-targetgroup-web-tg-c11b0633',
      });
    });

    it.each([
      { action: 'deregistered', path: '/web-tg/targets/deregister', method: 'POST' },
      { action: 'deleted with its group', path: '/web-tg', method: 'DELETE' },
    ])('should take the permission back when the function is $action', async (testCase) => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [lambdaGroup] });
      elbv2Mock.on(DescribeTargetHealthCommand).resolves({
        TargetHealthDescriptions: [{ Target: { Id: FUNCTION_ARN } }],
      });
      elbv2Mock.on(DeregisterTargetsCommand).resolves({});
      elbv2Mock.on(DeleteTargetGroupCommand).resolves({});
      // A function that was deleted meanwhile must not fail the request
      lambdaMock.on(RemovePermissionCommand).rejects(new Error('Function not found'));
      const body = testCase.method === 'POST' ? { targets: [{ id: FUNCTION_ARN }] } : undefined;

      // Act
      const response = await callRoutes(routes, testCase.path, testCase.method, body);

      // Assert
      expect(response.status).toBe(204);
      const revoked = lambdaMock.commandCalls(RemovePermissionCommand);
      expect(revoked.map((call) => call.args[0].input)).toEqual([
        { FunctionName: FUNCTION_ARN, StatementId: 'AWS-ALB_Invoke-targetgroup-web-tg-c11b0633' },
      ]);
    });

    it('should keep the permission when the target group cannot be deleted', async () => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [lambdaGroup] });
      elbv2Mock.on(DescribeTargetHealthCommand).resolves({
        TargetHealthDescriptions: [{ Target: { Id: FUNCTION_ARN } }],
      });
      elbv2Mock.on(DeleteTargetGroupCommand).rejects(elbError('ResourceInUse', 'It is in use'));

      // Act
      await callRoutes(routes, '/web-tg', 'DELETE');

      // Assert
      expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
    });

    it('should turn the health checks on without a protocol or port', async () => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [lambdaGroup] });
      elbv2Mock.on(ModifyTargetGroupCommand).resolves({});

      // Act
      await callRoutes(routes, '/web-tg/health-check', 'PATCH', {
        healthCheck: {
          enabled: true,
          path: '/health',
          healthyThreshold: 5,
          unhealthyThreshold: 2,
          timeout: 30,
          interval: 35,
          successCodes: '200',
        },
      });

      // Assert
      expect(elbv2Mock.commandCalls(ModifyTargetGroupCommand)[0]?.args[0].input).toEqual({
        TargetGroupArn: TG_ARN,
        HealthCheckEnabled: true,
        HealthCheckPath: '/health',
        HealthyThresholdCount: 5,
        UnhealthyThresholdCount: 2,
        HealthCheckTimeoutSeconds: 30,
        HealthCheckIntervalSeconds: 35,
        Matcher: { HttpCode: '200' },
      });
    });
  });

  it('should refuse an instance target group without a protocol', async () => {
    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'web-tg',
      targetType: 'instance',
      port: 80,
      vpcId: VPC_ID,
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should answer 409 when a listener still uses the target group', async () => {
    // Arrange
    elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [targetGroup()] });
    elbv2Mock.on(DeleteTargetGroupCommand).rejects(
      new ElasticLoadBalancingV2ServiceException({
        name: 'ResourceInUseException',
        message: `Target group '${TG_ARN}' is currently in use by a listener or a rule`,
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/web-tg', 'DELETE');

    // Assert
    expect(response).toEqual({
      status: 409,
      body: {
        error: {
          code: 'ResourceInUseException',
          message: 'A listener or a rule forwards to web-tg. Change that listener or rule first.',
        },
      },
    });
  });

  it('should answer 404 for a missing target group', async () => {
    // Arrange
    elbv2Mock.on(DescribeTargetGroupsCommand).rejects(
      new ElasticLoadBalancingV2ServiceException({
        name: 'TargetGroupNotFoundException',
        message: 'One or more target groups not found',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/web-tg/targets');

    // Assert
    expect(response.status).toBe(404);
  });

  it('should list the registered targets with their health', async () => {
    // Arrange
    elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [targetGroup()] });
    elbv2Mock.on(DescribeTargetHealthCommand).resolves({
      TargetHealthDescriptions: [
        {
          Target: { Id: INSTANCE_ID, Port: 80 },
          TargetHealth: {
            State: 'initial',
            Reason: 'Elb.RegistrationInProgress',
            Description: 'Target registration is in progress',
          },
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, '/web-tg/targets');

    // Assert
    expect(response.body).toEqual({
      targets: [
        {
          id: INSTANCE_ID,
          port: 80,
          availabilityZone: null,
          state: 'initial',
          reason: 'Elb.RegistrationInProgress',
          description: 'Target registration is in progress',
        },
      ],
    });
  });

  it('should deregister the chosen targets', async () => {
    // Arrange
    elbv2Mock.on(DescribeTargetGroupsCommand).resolves({ TargetGroups: [targetGroup()] });
    elbv2Mock.on(DeregisterTargetsCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/web-tg/targets/deregister', 'POST', {
      targets: [{ id: INSTANCE_ID, port: 80 }],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(elbv2Mock.commandCalls(DeregisterTargetsCommand)[0]?.args[0].input).toEqual({
      TargetGroupArn: TG_ARN,
      Targets: [{ Id: INSTANCE_ID, Port: 80 }],
    });
  });

  it('should send gRPC success codes as a gRPC matcher', async () => {
    // Arrange
    elbv2Mock
      .on(DescribeTargetGroupsCommand)
      .resolves({ TargetGroups: [targetGroup({ ProtocolVersion: 'GRPC' })] });
    elbv2Mock.on(ModifyTargetGroupCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/web-tg/health-check', 'PATCH', {
      healthCheck: { successCodes: '0-99' },
    });

    // Assert
    expect(response.status).toBe(204);
    const input = elbv2Mock.commandCalls(ModifyTargetGroupCommand)[0]?.args[0].input;
    expect(JSON.parse(JSON.stringify(input))).toEqual({
      TargetGroupArn: TG_ARN,
      Matcher: { GrpcCode: '0-99' },
    });
  });
});
