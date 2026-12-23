// What the ECS smoke scripts share: a cluster with an nginx task definition that logs to
// CloudWatch, made through the API, and its clean-up.
import { api, uniqueSuffix } from './smoke-run.mjs';

const POLL_MS = 1000;
const CLEAN_UP_TIMEOUT_MS = 60_000;
const NGINX_IMAGE = 'public.ecr.aws/docker/library/nginx:latest';
const EXECUTION_POLICY_ARN =
  'arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy';
const HTTP_CONFLICT = 409;
const WIDE_COLUMN_PX = 280;

const segment = encodeURIComponent;

export async function readApi(apiPath) {
  const response = await api('GET', apiPath);
  return response.ok ? response.json() : null;
}

/** Answers what `read` gives once it is truthy, and throws when that takes too long. */
export async function waitForValue(read, description, timeoutMs = CLEAN_UP_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Timed out waiting for ${description}`);
}

/** Where Container Insights writes; the log group outlives its cluster. */
export function containerInsightsLogGroup(clusterName) {
  return `/aws/ecs/containerinsights/${clusterName}/performance`;
}

/** For the last column of a table, which takes the width that the others leave. */
export async function expectWideColumn(page, name, minWidth = WIDE_COLUMN_PX) {
  const box = await page.getByRole('columnheader', { name }).boundingBox();
  if (!box || box.width < minWidth) {
    throw new Error(`The column ${name} is ${box?.width} px wide, not ${minWidth} px or more`);
  }
}

/** The default VPC and its subnets, as the forms preselect them. */
export async function defaultNetwork() {
  const { vpcs } = await readApi('/ec2/network/vpcs');
  const vpcId = vpcs.find((vpc) => vpc.isDefault).vpcId;
  const { subnets } = await readApi(`/ec2/network/subnets?vpcId=${vpcId}`);
  return { vpcId, subnetIds: subnets.map((subnet) => subnet.subnetId) };
}

/** Names are unique per run and start with "lc-ecs-", so what a stopped run leaves is easy to find. */
export function createEcsSmoke(area) {
  const suffix = uniqueSuffix();
  const clusterName = `lc-ecs-${area}-${suffix}`;
  const family = `lc-ecs-${area}-web-${suffix}`;
  const roleName = `lc-ecs-${area}-exec-${suffix}`;
  const logGroupName = `/ecs/${family}`;
  const clusterApi = `/ecs/clusters/${segment(clusterName)}`;
  const revisions = [];

  async function setUp({ taskDefinition = {}, cluster = {} } = {}) {
    await api('POST', '/cloudwatch/log-groups', { name: logGroupName });
    const roleResponse = await api('POST', '/iam/roles', {
      roleName,
      trustPolicy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Service: 'ecs-tasks.amazonaws.com' },
            Action: 'sts:AssumeRole',
          },
        ],
      }),
      policyArns: [EXECUTION_POLICY_ARN],
    });
    const { role } = await roleResponse.json();
    await api('POST', '/ecs/clusters', {
      clusterName,
      containerInsights: 'disabled',
      ...cluster,
    });
    const response = await api('POST', '/ecs/task-definitions', {
      family,
      networkMode: 'awsvpc',
      requiresCompatibilities: ['FARGATE'],
      cpu: '256',
      memory: '512',
      executionRoleArn: role.arn,
      containerDefinitions: [
        {
          name: 'web',
          image: NGINX_IMAGE,
          essential: true,
          portMappings: [{ name: 'http', containerPort: 80, protocol: 'tcp', appProtocol: 'http' }],
          mountPoints: [{ sourceVolume: 'scratch', containerPath: '/scratch' }],
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': logGroupName,
              'awslogs-region': 'us-east-1',
              'awslogs-stream-prefix': 'ecs',
            },
          },
        },
      ],
      volumes: [{ name: 'scratch' }],
      ...taskDefinition,
    });
    const body = await response.json();
    revisions.push(body.taskDefinition.revision);
  }

  async function listTasks(desiredStatus = 'RUNNING') {
    const body = await readApi(`${clusterApi}/tasks?desiredStatus=${desiredStatus}`);
    return body?.tasks ?? [];
  }

  async function deleteCluster() {
    const services = (await readApi(`${clusterApi}/services`))?.services ?? [];
    for (const { serviceName } of services) {
      await api('DELETE', `${clusterApi}/services/${segment(serviceName)}?force=true`);
    }
    const taskIds = (await listTasks()).map((task) => task.taskId);
    if (taskIds.length > 0) await api('POST', `${clusterApi}/tasks/stop`, { taskIds });
    // Refused with 409 while a service drains or a task stops
    await waitForValue(
      () =>
        api('DELETE', clusterApi).catch((error) => {
          if (error.message.includes(`answered ${HTTP_CONFLICT}`)) return null;
          throw error;
        }),
      'the cluster to be deletable',
    );
  }

  async function deleteTaskDefinition() {
    for (const revision of revisions) {
      const revisionApi = `/ecs/task-definitions/${segment(family)}/${revision}`;
      await api('POST', `${revisionApi}/deregister`);
      await api('DELETE', revisionApi);
    }
  }

  /** One part that can't be deleted does not keep the others. */
  async function cleanUp() {
    const errors = [];
    for (const deletePart of [
      deleteCluster,
      deleteTaskDefinition,
      () => api('DELETE', `/iam/roles/${segment(roleName)}`),
      () => api('DELETE', `/cloudwatch/log-groups/${segment(logGroupName)}`),
      () =>
        api('DELETE', `/cloudwatch/log-groups/${segment(containerInsightsLogGroup(clusterName))}`),
    ]) {
      await deletePart().catch((error) => errors.push(error.message));
    }
    if (errors.length > 0) throw new Error(`The clean-up failed: ${errors.join('; ')}`);
  }

  return {
    suffix,
    clusterName,
    clusterApi,
    clusterPath: `/ecs/clusters/${segment(clusterName)}`,
    family,
    logGroupName,
    setUp,
    listTasks,
    cleanUp,
  };
}
