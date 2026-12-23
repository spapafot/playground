import {
  ApplicationAutoScalingClient,
  RegisterScalableTargetCommand,
} from '@aws-sdk/client-application-auto-scaling';
import {
  CreateServiceCommand,
  DeleteServiceCommand,
  DescribeServicesCommand,
  ECSClient,
  ListServicesCommand,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateServiceCommand,
  type Service,
} from '@aws-sdk/client-ecs';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { ServiceDiscoveryClient } from '@aws-sdk/client-servicediscovery';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  answerServiceAfterCreate,
  callRoute,
  createTestEcsContext,
  ecsError,
  withApiErrors,
} from '../ecs-test-context.js';
import { createServicesRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
// Deleting a service deregisters its auto scaling first
const scalingMock = mockClient(ApplicationAutoScalingClient);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const cloudMapMock = mockClient(ServiceDiscoveryClient);
const CLUSTER = 'lc-ecs-cl';
const SERVICE = 'lc-ecs-svc';
const SERVICES_PATH = `/clusters/${CLUSTER}/services`;
const SERVICE_PATH = `${SERVICES_PATH}/${SERVICE}`;
const SERVICE_ARN = `arn:aws:ecs:us-east-1:000000000000:service/${CLUSTER}/${SERVICE}`;

const ACTIVE_SERVICE: Service = {
  serviceName: SERVICE,
  serviceArn: SERVICE_ARN,
  clusterArn: `arn:aws:ecs:us-east-1:000000000000:cluster/${CLUSTER}`,
  status: 'ACTIVE',
  desiredCount: 1,
  taskDefinition: 'arn:aws:ecs:us-east-1:000000000000:task-definition/web:1',
};

const CREATE_BODY = {
  serviceName: SERVICE,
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

const CREATE_BODY_WITH_EVERYTHING = {
  ...CREATE_BODY,
  loadBalancing: {
    type: 'application',
    containerName: 'web',
    containerPort: 80,
    healthCheckGracePeriodSeconds: 0,
    loadBalancer: {
      kind: 'new',
      name: 'front',
      subnetIds: ['subnet-1', 'subnet-2'],
      securityGroupIds: ['sg-1'],
    },
    listener: { kind: 'new', port: 80 },
    targetGroup: { kind: 'new', name: 'web', vpcId: 'vpc-1', healthCheckPath: '/' },
  },
  serviceConnect: { namespace: 'new-shop', endpoints: [] },
  serviceDiscovery: {
    service: {
      type: 'new',
      name: 'web',
      namespace: 'new-shop.local',
      vpcId: 'vpc-1',
      recordType: 'A',
      ttlSeconds: 15,
    },
  },
  autoScaling: { minCapacity: 1, maxCapacity: 2, policies: [] },
};

function routes() {
  return withApiErrors(createServicesRoutes(createTestEcsContext()));
}

describe('ECS services routes', () => {
  beforeEach(() => {
    ecsMock.reset();
    ecsMock.on(DescribeServicesCommand).resolves({ services: [] });
    scalingMock.reset();
    elbv2Mock.reset();
    cloudMapMock.reset();
  });

  describe('GET /clusters/:cluster/services', () => {
    it('should answer 200 with the services under "services"', async () => {
      // Arrange
      ecsMock.on(ListServicesCommand).resolves({ serviceArns: [SERVICE_ARN] });
      ecsMock.on(DescribeServicesCommand).resolves({ services: [ACTIVE_SERVICE] });

      // Act
      const response = await callRoute(routes(), SERVICES_PATH);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        services: [{ serviceName: SERVICE, clusterName: CLUSTER, taskDefinition: 'web:1' }],
      });
    });

    it('should answer 404 when the cluster does not exist', async () => {
      ecsMock
        .on(ListServicesCommand)
        .rejects(ecsError('ClusterNotFoundException', 'Cluster not found.'));

      const response = await callRoute(routes(), SERVICES_PATH);

      expect(response.status).toBe(404);
    });
  });

  describe('POST /clusters/:cluster/services', () => {
    it('should answer 201 with the created service', async () => {
      // Arrange
      ecsMock.on(CreateServiceCommand).resolves({});
      answerServiceAfterCreate(ecsMock, ACTIVE_SERVICE);

      // Act
      const response = await callRoute(routes(), SERVICES_PATH, 'POST', CREATE_BODY);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ service: { serviceName: SERVICE } });
      // Security groups default to none, which leaves them out of the call
      expect(
        ecsMock.commandCalls(CreateServiceCommand)[0]?.args[0].input.networkConfiguration,
      ).toEqual({
        awsvpcConfiguration: {
          subnets: ['subnet-1'],
          securityGroups: undefined,
          assignPublicIp: 'ENABLED',
        },
      });
    });

    it.each([
      ['a name with spaces', { ...CREATE_BODY, serviceName: 'bad name' }],
      ['a negative desired count', { ...CREATE_BODY, desiredCount: -1 }],
      ['an unknown launch type', { ...CREATE_BODY, launchType: 'EC2' }],
      [
        'a maximum percent below the minimum',
        {
          ...CREATE_BODY,
          deployment: { ...CREATE_BODY.deployment, minimumHealthyPercent: 100, maximumPercent: 50 },
        },
      ],
      [
        'a network without subnets',
        { ...CREATE_BODY, network: { subnets: [], assignPublicIp: true } },
      ],
      ['an empty capacity provider strategy', { ...CREATE_BODY, capacityProviderStrategy: [] }],
    ])('should answer 400 for %s', async (_label, body) => {
      // Act
      const response = await callRoute(routes(), SERVICES_PATH, 'POST', body);

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(ecsMock.commandCalls(CreateServiceCommand)).toHaveLength(0);
    });

    it('should say that deleted services count too when the emulator is full', async () => {
      // Arrange
      ecsMock
        .on(CreateServiceCommand)
        .rejects(
          ecsError(
            'ClientException',
            'this emulator holds at most 64 services; delete one before creating another',
          ),
        );

      // Act
      const response = await callRoute(routes(), SERVICES_PATH, 'POST', CREATE_BODY);

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: {
          error: { message: expect.stringMatching(/at most 64 services, and deleted ones count/) },
        },
      });
    });

    it.each(['ACTIVE', 'DRAINING'])(
      'should answer 409, and create and delete nothing, when a service with the name is %s',
      async (status) => {
        // Arrange: ECS can answer a repeated create with the service that exists
        ecsMock.on(DescribeServicesCommand).resolves({ services: [{ ...ACTIVE_SERVICE, status }] });
        ecsMock.on(CreateServiceCommand).resolves({ service: ACTIVE_SERVICE });
        scalingMock
          .on(RegisterScalableTargetCommand)
          .rejects(ecsError('ValidationException', 'No.'));

        // Act
        const response = await callRoute(
          routes(),
          SERVICES_PATH,
          'POST',
          CREATE_BODY_WITH_EVERYTHING,
        );

        // Assert
        expect(response).toMatchObject({
          status: 409,
          body: { error: { code: 'ServiceAlreadyExistsException' } },
        });
        expect(ecsMock.calls()).toHaveLength(ecsMock.commandCalls(DescribeServicesCommand).length);
        for (const mock of [scalingMock, elbv2Mock, cloudMapMock]) {
          expect(mock.calls()).toHaveLength(0);
        }
      },
    );

    it('should create a service with the name of a deleted (INACTIVE) one', async () => {
      // Arrange
      ecsMock
        .on(DescribeServicesCommand)
        .resolvesOnce({ services: [{ ...ACTIVE_SERVICE, status: 'INACTIVE' }] })
        .resolves({ services: [ACTIVE_SERVICE] });
      ecsMock.on(CreateServiceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), SERVICES_PATH, 'POST', CREATE_BODY);

      // Assert
      expect(response.status).toBe(201);
      expect(ecsMock.commandCalls(CreateServiceCommand)).toHaveLength(1);
    });

    it('should answer 409 with the name when ECS finds the name taken', async () => {
      // Arrange
      ecsMock
        .on(CreateServiceCommand)
        .rejects(ecsError('InvalidParameterException', 'Creation of service was not idempotent.'));

      // Act
      const response = await callRoute(routes(), SERVICES_PATH, 'POST', CREATE_BODY);

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: 'ServiceAlreadyExistsException',
          message: `The cluster already has a service named ${CREATE_BODY.serviceName}.`,
        },
      });
    });

    it('should answer 404 when the task definition does not exist', async () => {
      ecsMock
        .on(CreateServiceCommand)
        .rejects(ecsError('ClientException', 'TaskDefinition not found.'));

      const response = await callRoute(routes(), SERVICES_PATH, 'POST', CREATE_BODY);

      expect(response.status).toBe(404);
    });
  });

  describe('GET /clusters/:cluster/services/:service', () => {
    it('should answer 200 with the service under "service"', async () => {
      ecsMock.on(DescribeServicesCommand).resolves({ services: [ACTIVE_SERVICE] });

      const response = await callRoute(routes(), SERVICE_PATH);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ service: { serviceName: SERVICE, deployments: [] } });
    });

    it('should answer 404 for a MISSING service', async () => {
      // Arrange
      ecsMock
        .on(DescribeServicesCommand)
        .resolves({ services: [], failures: [{ arn: SERVICE_ARN, reason: 'MISSING' }] });

      // Act
      const response = await callRoute(routes(), SERVICE_PATH);

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'ServiceNotFoundException' } });
    });
  });

  describe('PATCH /clusters/:cluster/services/:service', () => {
    it('should answer 200 with the updated service', async () => {
      // Arrange
      ecsMock.on(UpdateServiceCommand).resolves({});
      ecsMock.on(DescribeServicesCommand).resolves({ services: [ACTIVE_SERVICE] });

      // Act
      const response = await callRoute(routes(), SERVICE_PATH, 'PATCH', {
        desiredCount: 3,
        forceNewDeployment: true,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ service: { serviceName: SERVICE } });
      expect(ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input).toMatchObject({
        desiredCount: 3,
        forceNewDeployment: true,
      });
    });

    it('should answer 400 for a fractional desired count', async () => {
      const response = await callRoute(routes(), SERVICE_PATH, 'PATCH', { desiredCount: 1.5 });

      expect(response.status).toBe(400);
    });

    it.each(['ServiceNotActiveException', 'UpdateInProgressException'])(
      'should answer 409 when ECS answers %s',
      async (name) => {
        ecsMock.on(UpdateServiceCommand).rejects(ecsError(name, 'Service was not ACTIVE.'));

        const response = await callRoute(routes(), SERVICE_PATH, 'PATCH', { desiredCount: 1 });

        expect(response.status).toBe(409);
      },
    );
  });

  describe('DELETE /clusters/:cluster/services/:service', () => {
    it('should answer 204 and scale to 0 first without force', async () => {
      // Arrange
      ecsMock.on(UpdateServiceCommand).resolves({});
      ecsMock.on(DeleteServiceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), SERVICE_PATH, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(ecsMock.commandCalls(UpdateServiceCommand)).toHaveLength(1);
      expect(ecsMock.commandCalls(DeleteServiceCommand)[0]?.args[0].input.force).toBe(false);
    });

    it('should answer 204 and delete at once with force=true', async () => {
      ecsMock.on(DeleteServiceCommand).resolves({});

      const response = await callRoute(routes(), `${SERVICE_PATH}?force=true`, 'DELETE');

      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(UpdateServiceCommand)).toHaveLength(0);
      expect(ecsMock.commandCalls(DeleteServiceCommand)[0]?.args[0].input.force).toBe(true);
    });

    it('should answer 400 for a force value other than true or false', async () => {
      const response = await callRoute(routes(), `${SERVICE_PATH}?force=yes`, 'DELETE');

      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(DeleteServiceCommand)).toHaveLength(0);
    });

    it('should answer 404 when ECS answers ServiceNotFoundException', async () => {
      ecsMock
        .on(DeleteServiceCommand)
        .rejects(ecsError('ServiceNotFoundException', 'UnknownError'));

      const response = await callRoute(routes(), `${SERVICE_PATH}?force=true`, 'DELETE');

      expect(response.status).toBe(404);
    });
  });

  describe('PUT /clusters/:cluster/services/:service/tags', () => {
    it('should answer 204 after replacing the tags', async () => {
      // Arrange
      ecsMock.on(DescribeServicesCommand).resolves({ services: [ACTIVE_SERVICE] });
      ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [{ key: 'old', value: '' }] });
      ecsMock.on(UntagResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `${SERVICE_PATH}/tags`, 'PUT', { tags: {} });

      // Assert
      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: SERVICE_ARN,
        tagKeys: ['old'],
      });
      expect(ecsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
    });

    it('should answer 400 for a tag value that is not a string', async () => {
      const response = await callRoute(routes(), `${SERVICE_PATH}/tags`, 'PUT', {
        tags: { team: 1 },
      });

      expect(response.status).toBe(400);
    });
  });
});
