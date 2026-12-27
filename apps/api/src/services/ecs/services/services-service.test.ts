import { ApplicationAutoScalingClient } from '@aws-sdk/client-application-auto-scaling';
import {
  CreateServiceCommand,
  DeleteServiceCommand,
  DescribeServicesCommand,
  ECSClient,
  ListServicesCommand,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UpdateServiceCommand,
  type Service,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { answerServiceAfterCreate, createTestEcsContext } from '../ecs-test-context.js';
import {
  createService,
  deleteService,
  getService,
  listServices,
  setServiceTags,
  toServiceDetail,
  toServiceSummary,
  updateService,
} from './services-service.js';

const ecsMock = mockClient(ECSClient);
// Deleting a service deregisters its auto scaling first
mockClient(ApplicationAutoScalingClient);
const CLUSTER = 'lc-ecs-cl';
const SERVICE = 'lc-ecs-svc';
const ARN_PREFIX = 'arn:aws:ecs:us-east-1:000000000000';
const SERVICE_ARN = `${ARN_PREFIX}:service/${CLUSTER}/${SERVICE}`;
const TASK_DEFINITION_ARN = `${ARN_PREFIX}:task-definition/web:2`;

function service(overrides: Partial<Service> = {}): Service {
  return {
    serviceName: SERVICE,
    serviceArn: SERVICE_ARN,
    clusterArn: `${ARN_PREFIX}:cluster/${CLUSTER}`,
    status: 'ACTIVE',
    schedulingStrategy: 'REPLICA',
    desiredCount: 2,
    runningCount: 1,
    pendingCount: 1,
    launchType: 'FARGATE',
    taskDefinition: TASK_DEFINITION_ARN,
    createdAt: new Date('2026-12-08T10:00:00.000Z'),
    deployments: [
      {
        id: 'ecs-svc/1',
        status: 'ACTIVE',
        rolloutState: 'COMPLETED',
        taskDefinition: `${ARN_PREFIX}:task-definition/web:1`,
        createdAt: new Date('2026-12-08T10:00:00.000Z'),
      },
      {
        id: 'ecs-svc/2',
        status: 'PRIMARY',
        rolloutState: 'IN_PROGRESS',
        rolloutStateReason: 'ECS deployment ecs-svc/2 in progress.',
        taskDefinition: TASK_DEFINITION_ARN,
        desiredCount: 2,
        pendingCount: 1,
        runningCount: 1,
        failedTasks: 0,
        createdAt: new Date('2026-12-08T11:00:00.000Z'),
        updatedAt: new Date('2026-12-08T11:00:01.000Z'),
      },
    ],
    ...overrides,
  };
}

const DEPLOYMENT = {
  minimumHealthyPercent: 100,
  maximumPercent: 200,
  circuitBreaker: { enable: true, rollback: true },
};
const NETWORK = { subnets: ['subnet-1'], securityGroups: ['sg-1'], assignPublicIp: true };

describe('services-service', () => {
  beforeEach(() => {
    ecsMock.reset();
  });

  describe('toServiceSummary', () => {
    it('should name the task definition revision and the PRIMARY rollout state', () => {
      // Act
      const summary = toServiceSummary(service());

      // Assert
      expect(summary).toEqual({
        serviceName: SERVICE,
        serviceArn: SERVICE_ARN,
        clusterName: CLUSTER,
        status: 'ACTIVE',
        schedulingStrategy: 'REPLICA',
        desiredCount: 2,
        runningCount: 1,
        pendingCount: 1,
        launchType: 'FARGATE',
        capacityProviderStrategy: [],
        taskDefinition: 'web:2',
        rolloutState: 'IN_PROGRESS',
        createdAt: '2026-12-08T10:00:00.000Z',
      });
    });

    it('should answer nulls and zeros for a service without details', () => {
      expect(toServiceSummary({ serviceArn: SERVICE_ARN })).toMatchObject({
        serviceName: SERVICE,
        desiredCount: 0,
        launchType: null,
        taskDefinition: null,
        rolloutState: null,
        createdAt: null,
      });
    });
  });

  describe('toServiceDetail', () => {
    it('should sort deployments and events newest first and map the configuration', () => {
      // Arrange
      const source = service({
        platformVersion: 'LATEST',
        deploymentConfiguration: {
          minimumHealthyPercent: 50,
          maximumPercent: 150,
          strategy: 'ROLLING',
          deploymentCircuitBreaker: { enable: true, rollback: false },
        },
        networkConfiguration: {
          awsvpcConfiguration: { subnets: ['subnet-1'], assignPublicIp: 'DISABLED' },
        },
        events: [
          { id: 'old', createdAt: new Date('2026-12-08T10:00:00.000Z'), message: 'first' },
          { id: 'new', createdAt: new Date('2026-12-08T12:00:00.000Z'), message: 'second' },
        ],
        tags: [{ key: 'team', value: 'ecs' }],
      });

      // Act
      const detail = toServiceDetail(source);

      // Assert
      expect(detail.deployments.map((deployment) => deployment.id)).toEqual([
        'ecs-svc/2',
        'ecs-svc/1',
      ]);
      expect(detail.deployments[0]).toEqual({
        id: 'ecs-svc/2',
        status: 'PRIMARY',
        rolloutState: 'IN_PROGRESS',
        rolloutStateReason: 'ECS deployment ecs-svc/2 in progress.',
        taskDefinition: 'web:2',
        desiredCount: 2,
        pendingCount: 1,
        runningCount: 1,
        failedTasks: 0,
        createdAt: '2026-12-08T11:00:00.000Z',
        updatedAt: '2026-12-08T11:00:01.000Z',
      });
      expect(detail.events.map((event) => event.id)).toEqual(['new', 'old']);
      expect(detail.deploymentConfiguration).toEqual({
        minimumHealthyPercent: 50,
        maximumPercent: 150,
        circuitBreaker: { enable: true, rollback: false },
        strategy: 'ROLLING',
      });
      expect(detail.networkConfiguration).toEqual({
        subnets: ['subnet-1'],
        securityGroups: [],
        assignPublicIp: false,
      });
      expect(detail.tags).toEqual({ team: 'ecs' });
    });

    it('should turn the circuit breaker off when the configuration has none', () => {
      const detail = toServiceDetail(service({ deploymentConfiguration: undefined }));

      expect(detail.deploymentConfiguration).toEqual({
        minimumHealthyPercent: null,
        maximumPercent: null,
        circuitBreaker: { enable: false, rollback: false },
        strategy: null,
      });
      expect(detail.networkConfiguration).toBeNull();
    });
  });

  describe('listServices', () => {
    it('should describe the services in batches of 10 and leave INACTIVE ones out', async () => {
      // Arrange
      const arns = Array.from({ length: 12 }, (_item, index) => `${SERVICE_ARN}-${index}`);
      ecsMock
        .on(ListServicesCommand, { nextToken: undefined })
        .resolves({ serviceArns: arns.slice(0, 6), nextToken: 'page-2' })
        .on(ListServicesCommand, { nextToken: 'page-2' })
        .resolves({ serviceArns: arns.slice(6) });
      ecsMock
        .on(DescribeServicesCommand)
        .resolvesOnce({
          services: [
            service({ serviceName: 'a' }),
            service({ serviceName: 'b', status: 'DRAINING' }),
          ],
        })
        .resolves({ services: [service({ serviceName: 'c', status: 'INACTIVE' })] });

      // Act
      const services = await listServices(createTestEcsContext(), CLUSTER);

      // Assert
      expect(services.map((item) => item.serviceName)).toEqual(['a', 'b']);
      const batches = ecsMock
        .commandCalls(DescribeServicesCommand)
        .map((call) => call.args[0].input);
      expect(batches.map((input) => input.services?.length)).toEqual([10, 2]);
      expect(batches[0]?.cluster).toBe(CLUSTER);
    });
  });

  describe('getService', () => {
    it('should describe the service with its tags', async () => {
      // Arrange
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service()] });

      // Act
      const detail = await getService(createTestEcsContext(), CLUSTER, SERVICE);

      // Assert
      expect(detail.serviceName).toBe(SERVICE);
      expect(ecsMock.commandCalls(DescribeServicesCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        services: [SERVICE],
        include: ['TAGS'],
      });
    });

    it('should throw a 404 error for a MISSING service', async () => {
      // Arrange
      ecsMock
        .on(DescribeServicesCommand)
        .resolves({ services: [], failures: [{ arn: SERVICE_ARN, reason: 'MISSING' }] });

      // Act
      const result = getService(createTestEcsContext(), CLUSTER, SERVICE);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'ServiceNotFoundException',
        message: `The service ${SERVICE} does not exist in the cluster ${CLUSTER}.`,
        $metadata: { httpStatusCode: 404 },
      });
    });

    it('should throw a 404 error for a deleted (INACTIVE) service', async () => {
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service({ status: 'INACTIVE' })] });

      const result = getService(createTestEcsContext(), CLUSTER, SERVICE);

      await expect(result).rejects.toMatchObject({ name: 'ServiceNotFoundException' });
    });

    it('should still answer a DRAINING service', async () => {
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service({ status: 'DRAINING' })] });

      const detail = await getService(createTestEcsContext(), CLUSTER, SERVICE);

      expect(detail.status).toBe('DRAINING');
    });
  });

  describe('createService', () => {
    it('should send the launch type, deployment, network and tags', async () => {
      // Arrange
      ecsMock.on(CreateServiceCommand).resolves({});
      answerServiceAfterCreate(ecsMock, service());

      // Act
      const detail = await createService(createTestEcsContext(), CLUSTER, {
        serviceName: SERVICE,
        taskDefinition: 'web:2',
        desiredCount: 2,
        launchType: 'FARGATE',
        platformVersion: 'LATEST',
        deployment: DEPLOYMENT,
        network: NETWORK,
        tags: { team: 'ecs' },
      });

      // Assert
      expect(detail.serviceName).toBe(SERVICE);
      expect(ecsMock.commandCalls(CreateServiceCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        serviceName: SERVICE,
        taskDefinition: 'web:2',
        desiredCount: 2,
        launchType: 'FARGATE',
        platformVersion: 'LATEST',
        deploymentConfiguration: {
          minimumHealthyPercent: 100,
          maximumPercent: 200,
          deploymentCircuitBreaker: { enable: true, rollback: true },
        },
        networkConfiguration: {
          awsvpcConfiguration: {
            subnets: ['subnet-1'],
            securityGroups: ['sg-1'],
            assignPublicIp: 'ENABLED',
          },
        },
        tags: [{ key: 'team', value: 'ecs' }],
      });
    });

    it('should send the strategy instead of the launch type and no rollback without the breaker', async () => {
      // Arrange
      ecsMock.on(CreateServiceCommand).resolves({});
      answerServiceAfterCreate(ecsMock, service());
      const strategy = [
        { capacityProvider: 'FARGATE', weight: 1, base: 1 },
        { capacityProvider: 'FARGATE_SPOT', weight: 2, base: 0 },
      ];

      // Act
      await createService(createTestEcsContext(), CLUSTER, {
        serviceName: SERVICE,
        taskDefinition: 'web',
        desiredCount: 1,
        capacityProviderStrategy: strategy,
        deployment: { ...DEPLOYMENT, circuitBreaker: { enable: false, rollback: true } },
        tags: {},
      });

      // Assert
      const sent = ecsMock.commandCalls(CreateServiceCommand)[0]?.args[0].input;
      expect(sent?.capacityProviderStrategy).toEqual(strategy);
      expect(sent?.launchType).toBeUndefined();
      expect(sent?.deploymentConfiguration?.deploymentCircuitBreaker).toEqual({
        enable: false,
        rollback: false,
      });
      expect(sent?.networkConfiguration).toBeUndefined();
      expect(sent?.tags).toBeUndefined();
    });
  });

  describe('updateService', () => {
    it('should send only the given fields and answer the updated service', async () => {
      // Arrange
      ecsMock.on(UpdateServiceCommand).resolves({});
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service()] });

      // Act
      await updateService(createTestEcsContext(), CLUSTER, SERVICE, {
        taskDefinition: 'web:3',
        forceNewDeployment: true,
      });

      // Assert
      expect(ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        service: SERVICE,
        desiredCount: undefined,
        taskDefinition: 'web:3',
        forceNewDeployment: true,
        deploymentConfiguration: undefined,
        networkConfiguration: undefined,
      });
    });

    it('should map the deployment settings and network', async () => {
      // Arrange
      ecsMock.on(UpdateServiceCommand).resolves({});
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service()] });

      // Act
      await updateService(createTestEcsContext(), CLUSTER, SERVICE, {
        desiredCount: 0,
        deployment: DEPLOYMENT,
        network: { ...NETWORK, assignPublicIp: false },
      });

      // Assert
      expect(ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input).toMatchObject({
        desiredCount: 0,
        deploymentConfiguration: { deploymentCircuitBreaker: { enable: true, rollback: true } },
        networkConfiguration: { awsvpcConfiguration: { assignPublicIp: 'DISABLED' } },
      });
    });
  });

  describe('deleteService', () => {
    beforeEach(() => {
      ecsMock
        .on(DescribeServicesCommand)
        .resolves({ services: [{ serviceName: SERVICE, status: 'ACTIVE' }] });
    });

    it('should scale the service to 0 before deleting it without force', async () => {
      // Arrange
      ecsMock.on(UpdateServiceCommand).resolves({});
      ecsMock.on(DeleteServiceCommand).resolves({});

      // Act
      await deleteService(createTestEcsContext(), CLUSTER, SERVICE, false);

      // Assert
      expect(ecsMock.commandCalls(UpdateServiceCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        service: SERVICE,
        desiredCount: 0,
      });
      expect(ecsMock.commandCalls(DeleteServiceCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        service: SERVICE,
        force: false,
      });
    });

    it('should delete at once with force, without scaling', async () => {
      ecsMock.on(DeleteServiceCommand).resolves({});

      await deleteService(createTestEcsContext(), CLUSTER, SERVICE, true);

      expect(ecsMock.commandCalls(UpdateServiceCommand)).toHaveLength(0);
      expect(ecsMock.commandCalls(DeleteServiceCommand)[0]?.args[0].input).toMatchObject({
        force: true,
      });
    });
  });

  describe('setServiceTags', () => {
    it('should replace the tags on the service ARN', async () => {
      // Arrange
      ecsMock.on(DescribeServicesCommand).resolves({ services: [service()] });
      ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [] });
      ecsMock.on(TagResourceCommand).resolves({});

      // Act
      await setServiceTags(createTestEcsContext(), CLUSTER, SERVICE, { team: 'ecs' });

      // Assert
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: SERVICE_ARN,
        tags: [{ key: 'team', value: 'ecs' }],
      });
    });
  });
});
