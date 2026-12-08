import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  TaskDefinitionFamilySummary,
  TaskDefinitionRevisionSummary,
} from './task-definitions-service.js';

const BASE = '/api/ecs/task-definitions';
const app = liveApp();
const family = uniqueName('lc-ecs-td');
const registeredRevisions: number[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

interface RegisteredTaskDefinition {
  taskDefinition: { revision: number; status: string; family: string };
  tags: Record<string, string>;
}

const fargateDefinition = {
  family,
  requiresCompatibilities: ['FARGATE'],
  networkMode: 'awsvpc',
  cpu: '1024',
  memory: '3072',
  runtimePlatform: { operatingSystemFamily: 'LINUX', cpuArchitecture: 'X86_64' },
  containerDefinitions: [
    {
      name: 'Main',
      image: 'nginx:latest',
      essential: true,
      portMappings: [
        { containerPort: 80, protocol: 'tcp', name: 'main-80-tcp', appProtocol: 'http' },
      ],
      healthCheck: { command: ['CMD-SHELL', 'exit 0'], interval: 30, timeout: 5, retries: 3 },
    },
  ],
  tags: [{ key: 'suite', value: 'live' }],
};

async function register(body: unknown): Promise<RegisteredTaskDefinition> {
  const response = await send('', 'POST', body);
  const result = (await response.json()) as RegisteredTaskDefinition;
  expect(response.status, JSON.stringify(result)).toBe(201);
  registeredRevisions.push(result.taskDefinition.revision);
  return result;
}

async function listFamilies(status: string): Promise<TaskDefinitionFamilySummary[]> {
  const response = await send(`?status=${status}`);
  return ((await response.json()) as { families: TaskDefinitionFamilySummary[] }).families;
}

describeLive('ECS task definitions against the emulator', () => {
  afterAll(async () => {
    for (const revision of registeredRevisions) {
      await send(`/${family}/${revision}/deregister`, 'POST');
      await send(`/${family}/${revision}`, 'DELETE');
    }
  });

  it('should create the awslogs log group before registering when asked to', async () => {
    // Without the group, AWS's default execution role cannot create it and the task never starts
    const loggedFamily = uniqueName('lc-ecs-tdlog');
    const logGroup = `/ecs/${loggedFamily}`;
    const logGroupPath = `/api/cloudwatch/log-groups/${encodeURIComponent(logGroup)}`;
    const logged = {
      ...fargateDefinition,
      family: loggedFamily,
      executionRoleArn: 'arn:aws:iam::000000000000:role/ecsTaskExecutionRole',
      containerDefinitions: [
        {
          ...fargateDefinition.containerDefinitions[0],
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': logGroup,
              'awslogs-region': 'us-east-1',
              'awslogs-stream-prefix': 'ecs',
              'awslogs-create-group': 'true',
            },
          },
        },
      ],
    };
    try {
      const response = await send('?createLogGroups=true', 'POST', logged);
      expect(response.status, await response.clone().text()).toBe(201);

      expect((await app.request(logGroupPath)).status).toBe(200);
    } finally {
      await send(`/${loggedFamily}/1/deregister`, 'POST');
      await send(`/${loggedFamily}/1`, 'DELETE');
      await app.request(logGroupPath, { method: 'DELETE' });
    }
  });

  it('should register a revision, leaving out the read-only members of a described one', async () => {
    const result = await register({ ...fargateDefinition, revision: 42, status: 'INACTIVE' });

    expect(result.taskDefinition).toMatchObject({ family, revision: 1, status: 'ACTIVE' });
    expect(result.tags).toEqual({ suite: 'live' });
  });

  it('should refuse awslogs on Fargate without an execution role', async () => {
    const [container] = fargateDefinition.containerDefinitions;
    const response = await send('', 'POST', {
      ...fargateDefinition,
      containerDefinitions: [
        {
          ...container,
          logConfiguration: {
            logDriver: 'awslogs',
            options: { 'awslogs-group': `/ecs/${family}` },
          },
        },
      ],
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { message: expect.stringContaining('execution role ARN') },
    });
  });

  it('should list the family as ACTIVE with its newest revision', async () => {
    await register(fargateDefinition);

    const families = await listFamilies('ACTIVE');

    expect(families.find((summary) => summary.family === family)).toEqual({
      family,
      latestRevision: 2,
      status: 'ACTIVE',
      latestActiveRevision: 2,
    });
  });

  it('should describe a revision with its tags and save a new tag set', async () => {
    const tagsResponse = await send(`/${family}/1/tags`, 'PUT', { tags: { team: 'blue' } });
    const response = await send(`/${family}/1`);
    const detail = (await response.json()) as RegisteredTaskDefinition;

    expect(tagsResponse.status).toBe(204);
    expect(detail.taskDefinition.revision).toBe(1);
    expect(detail.tags).toEqual({ team: 'blue' });
  });

  it('should refuse to delete an ACTIVE revision with 409', async () => {
    const response = await send(`/${family}/1`, 'DELETE');

    expect(response.status).toBe(409);
  });

  it('should deregister and then delete a revision, which stays DELETE_IN_PROGRESS', async () => {
    const deregisterResponse = await send(`/${family}/1/deregister`, 'POST');
    const deleteResponse = await send(`/${family}/1`, 'DELETE');
    const revisionsResponse = await send(`/${family}`);
    const { revisions } = (await revisionsResponse.json()) as {
      revisions: TaskDefinitionRevisionSummary[];
    };

    expect(deregisterResponse.status).toBe(200);
    expect(deleteResponse.status).toBe(204);
    expect(revisions.map(({ revision, status }) => ({ revision, status }))).toEqual([
      { revision: 2, status: 'ACTIVE' },
      { revision: 1, status: 'DELETE_IN_PROGRESS' },
    ]);
    expect(revisions[1]?.deregisteredAt).not.toBeNull();
  });

  it('should keep the family listed as INACTIVE once no revision is active', async () => {
    await send(`/${family}/2/deregister`, 'POST');

    const inactive = await listFamilies('INACTIVE');
    const active = await listFamilies('ACTIVE');

    expect(inactive.find((summary) => summary.family === family)).toMatchObject({
      latestRevision: 2,
      status: 'INACTIVE',
      latestActiveRevision: null,
    });
    expect(active.some((summary) => summary.family === family)).toBe(false);
  });

  it('should answer 404 for a revision and a family that do not exist', async () => {
    const revisionResponse = await send(`/${family}/99`);
    const familyResponse = await send(`/${uniqueName('lc-ecs-td-none')}`);

    expect(revisionResponse.status).toBe(404);
    expect(familyResponse.status).toBe(404);
  });
});
