import { CloudWatchLogsClient, CreateLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import {
  DeleteTaskDefinitionsCommand,
  DeregisterTaskDefinitionCommand,
  DescribeTaskDefinitionCommand,
  ECSClient,
  ListTagsForResourceCommand,
  ListTaskDefinitionFamiliesCommand,
  ListTaskDefinitionsCommand,
  RegisterTaskDefinitionCommand,
  TagResourceCommand,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, ecsError, withApiErrors } from '../ecs-test-context.js';
import { createTaskDefinitionsRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const logsMock = mockClient(CloudWatchLogsClient);
const ARN = 'arn:aws:ecs:us-east-1:000000000000:task-definition/web:1';

const REGISTER_BODY = {
  family: 'web',
  requiresCompatibilities: ['FARGATE'],
  networkMode: 'awsvpc',
  cpu: '1024',
  memory: '3072',
  containerDefinitions: [{ name: 'Main', image: 'nginx:latest', essential: true }],
  tags: [{ key: 'team', value: 'blue' }],
};

function routes() {
  return withApiErrors(createTaskDefinitionsRoutes(createTestEcsContext()));
}

beforeEach(() => {
  ecsMock.reset();
});

describe('ECS task definition routes', () => {
  describe('GET /task-definitions', () => {
    it('should list ACTIVE families by default', async () => {
      ecsMock.on(ListTaskDefinitionFamiliesCommand).resolves({ families: ['web'] });
      ecsMock
        .on(ListTaskDefinitionsCommand)
        .resolves({ taskDefinitionArns: [] })
        .on(ListTaskDefinitionsCommand, { status: 'ACTIVE' })
        .resolves({ taskDefinitionArns: [ARN] });

      const response = await callRoute(routes(), '/task-definitions');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        families: [{ family: 'web', latestRevision: 1, status: 'ACTIVE', latestActiveRevision: 1 }],
      });
      expect(ecsMock.commandCalls(ListTaskDefinitionFamiliesCommand)[0]?.args[0].input.status).toBe(
        'ACTIVE',
      );
    });

    it('should pass the status filter on', async () => {
      ecsMock.on(ListTaskDefinitionFamiliesCommand).resolves({ families: [] });

      await callRoute(routes(), '/task-definitions?status=ALL');

      expect(ecsMock.commandCalls(ListTaskDefinitionFamiliesCommand)[0]?.args[0].input.status).toBe(
        'ALL',
      );
    });

    it('should refuse a status the emulator does not take', async () => {
      const response = await callRoute(routes(), '/task-definitions?status=DELETE_IN_PROGRESS');

      expect(response.status).toBe(400);
      expect(ecsMock.calls()).toHaveLength(0);
    });
  });

  describe('POST /task-definitions', () => {
    it('should register the body as given and answer 201 with the revision and tags', async () => {
      // Arrange
      ecsMock.on(RegisterTaskDefinitionCommand).resolves({
        taskDefinition: { taskDefinitionArn: ARN, family: 'web', revision: 1 },
        tags: [{ key: 'team', value: 'blue' }],
      });

      // Act
      const response = await callRoute(routes(), '/task-definitions', 'POST', REGISTER_BODY);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        taskDefinition: { taskDefinitionArn: ARN, family: 'web', revision: 1 },
        tags: { team: 'blue' },
      });
      expect(ecsMock.commandCalls(RegisterTaskDefinitionCommand)[0]?.args[0].input).toEqual(
        REGISTER_BODY,
      );
    });

    it.each([
      ['a family with a space', { ...REGISTER_BODY, family: 'my family' }],
      ['no container', { ...REGISTER_BODY, containerDefinitions: [] }],
      ['a container without an image', { ...REGISTER_BODY, containerDefinitions: [{ name: 'a' }] }],
      [
        'eleven containers',
        {
          ...REGISTER_BODY,
          containerDefinitions: Array.from({ length: 11 }, (_, index) => ({
            name: `c${index}`,
            image: 'nginx',
          })),
        },
      ],
      ['a tag without a key', { ...REGISTER_BODY, tags: [{ key: '', value: 'x' }] }],
    ])('should refuse %s', async (_label, body) => {
      const response = await callRoute(routes(), '/task-definitions', 'POST', body);

      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(RegisterTaskDefinitionCommand)).toHaveLength(0);
    });

    describe('with createLogGroups', () => {
      const LOGGED_BODY = {
        ...REGISTER_BODY,
        containerDefinitions: [
          {
            name: 'Main',
            image: 'nginx:latest',
            logConfiguration: {
              logDriver: 'awslogs',
              options: { 'awslogs-group': '/ecs/web', 'awslogs-create-group': 'true' },
            },
          },
          {
            name: 'sidecar',
            image: 'busybox',
            logConfiguration: { logDriver: 'awslogs', options: { 'awslogs-group': '/ecs/web' } },
          },
          { name: 'quiet', image: 'busybox' },
        ],
      };

      beforeEach(() => {
        logsMock.reset();
        ecsMock.on(RegisterTaskDefinitionCommand).resolves({
          taskDefinition: { taskDefinitionArn: ARN, family: 'web', revision: 1 },
        });
      });

      it('should create each awslogs log group once before registering', async () => {
        // Arrange
        logsMock.on(CreateLogGroupCommand).resolves({});

        // Act
        const response = await callRoute(
          routes(),
          '/task-definitions?createLogGroups=true',
          'POST',
          LOGGED_BODY,
        );

        // Assert
        expect(response.status).toBe(201);
        const created = logsMock
          .commandCalls(CreateLogGroupCommand)
          .map((call) => call.args[0].input);
        expect(created).toEqual([{ logGroupName: '/ecs/web' }]);
      });

      it('should register when the log group already exists', async () => {
        // Arrange
        logsMock
          .on(CreateLogGroupCommand)
          .rejects(ecsError('ResourceAlreadyExistsException', 'The log group already exists.'));

        // Act
        const response = await callRoute(
          routes(),
          '/task-definitions?createLogGroups=true',
          'POST',
          LOGGED_BODY,
        );

        // Assert
        expect(response.status).toBe(201);
        expect(ecsMock.commandCalls(RegisterTaskDefinitionCommand)).toHaveLength(1);
      });

      it('should not register when a log group cannot be created', async () => {
        // Arrange
        logsMock
          .on(CreateLogGroupCommand)
          .rejects(ecsError('InvalidParameterException', 'Invalid log group name.'));

        // Act
        const response = await callRoute(
          routes(),
          '/task-definitions?createLogGroups=true',
          'POST',
          LOGGED_BODY,
        );

        // Assert
        expect(response.status).toBe(400);
        expect(ecsMock.commandCalls(RegisterTaskDefinitionCommand)).toHaveLength(0);
      });

      it('should create no log group without the option', async () => {
        const response = await callRoute(routes(), '/task-definitions', 'POST', LOGGED_BODY);

        expect(response.status).toBe(201);
        expect(logsMock.commandCalls(CreateLogGroupCommand)).toHaveLength(0);
      });
    });

    it('should answer 400 with the emulator message when it refuses the definition', async () => {
      const message =
        'Fargate requires task definition to have execution role ARN to support log driver awslogs.';
      ecsMock.on(RegisterTaskDefinitionCommand).rejects(ecsError('ClientException', message));

      const response = await callRoute(routes(), '/task-definitions', 'POST', REGISTER_BODY);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: { code: 'ClientException', message } });
    });
  });

  describe('GET /task-definitions/:family', () => {
    it('should list the revisions of the family', async () => {
      ecsMock
        .on(ListTaskDefinitionsCommand)
        .resolves({ taskDefinitionArns: [] })
        .on(ListTaskDefinitionsCommand, { status: 'ACTIVE' })
        .resolves({ taskDefinitionArns: [ARN] });
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({
        taskDefinition: { status: 'ACTIVE', registeredAt: new Date('2026-12-08T10:00:00Z') },
      });

      const response = await callRoute(routes(), '/task-definitions/web');

      expect(response.body).toEqual({
        revisions: [
          {
            revision: 1,
            status: 'ACTIVE',
            taskDefinitionArn: ARN,
            registeredAt: '2026-12-08T10:00:00.000Z',
            deregisteredAt: null,
          },
        ],
      });
    });

    it('should answer 404 for a family without revisions', async () => {
      ecsMock.on(ListTaskDefinitionsCommand).resolves({ taskDefinitionArns: [] });

      const response = await callRoute(routes(), '/task-definitions/missing');

      expect(response.status).toBe(404);
    });
  });

  describe('GET /task-definitions/:family/:revision', () => {
    it('should answer the task definition and its tags', async () => {
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({
        taskDefinition: { taskDefinitionArn: ARN, revision: 1 },
        tags: [],
      });

      const response = await callRoute(routes(), '/task-definitions/web/1');

      expect(response.body).toEqual({
        taskDefinition: { taskDefinitionArn: ARN, revision: 1 },
        tags: {},
      });
    });

    it('should answer 404 when the emulator cannot describe the revision', async () => {
      ecsMock
        .on(DescribeTaskDefinitionCommand)
        .rejects(ecsError('ClientException', 'Unable to describe task definition.'));

      const response = await callRoute(routes(), '/task-definitions/web/9');

      expect(response.status).toBe(404);
    });

    it('should refuse a revision that is not a positive number', async () => {
      const response = await callRoute(routes(), '/task-definitions/web/latest');

      expect(response.status).toBe(400);
      expect(ecsMock.calls()).toHaveLength(0);
    });
  });

  describe('POST /task-definitions/:family/:revision/deregister', () => {
    it('should deregister family:revision and answer the INACTIVE task definition', async () => {
      ecsMock
        .on(DeregisterTaskDefinitionCommand)
        .resolves({ taskDefinition: { taskDefinitionArn: ARN, status: 'INACTIVE' } });

      const response = await callRoute(routes(), '/task-definitions/web/1/deregister', 'POST');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        taskDefinition: { taskDefinitionArn: ARN, status: 'INACTIVE' },
      });
      expect(ecsMock.commandCalls(DeregisterTaskDefinitionCommand)[0]?.args[0].input).toEqual({
        taskDefinition: 'web:1',
      });
    });
  });

  describe('DELETE /task-definitions/:family/:revision', () => {
    it('should answer 204 once the revision is DELETE_IN_PROGRESS', async () => {
      ecsMock.on(DeleteTaskDefinitionsCommand).resolves({
        taskDefinitions: [{ status: 'DELETE_IN_PROGRESS' }],
        failures: [],
      });

      const response = await callRoute(routes(), '/task-definitions/web/1', 'DELETE');

      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(DeleteTaskDefinitionsCommand)[0]?.args[0].input).toEqual({
        taskDefinitions: ['web:1'],
      });
    });

    it('should answer 409 for an ACTIVE revision', async () => {
      ecsMock.on(DeleteTaskDefinitionsCommand).resolves({
        failures: [
          { arn: ARN, reason: 'The specified task definition is still in ACTIVE status.' },
        ],
      });

      const response = await callRoute(routes(), '/task-definitions/web/1', 'DELETE');

      expect(response.status).toBe(409);
    });
  });

  describe('PUT /task-definitions/:family/:revision/tags', () => {
    it('should save the tag set and answer 204', async () => {
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({
        taskDefinition: { taskDefinitionArn: ARN },
      });
      ecsMock.on(ListTagsForResourceCommand).resolves({ tags: [] });

      const response = await callRoute(routes(), '/task-definitions/web/1/tags', 'PUT', {
        tags: { team: 'blue' },
      });

      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input.tags).toEqual([
        { key: 'team', value: 'blue' },
      ]);
    });

    it('should refuse an empty tag key', async () => {
      const response = await callRoute(routes(), '/task-definitions/web/1/tags', 'PUT', {
        tags: { '': 'x' },
      });

      expect(response.status).toBe(400);
    });
  });
});
