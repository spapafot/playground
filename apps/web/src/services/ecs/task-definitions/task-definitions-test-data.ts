import type {
  TaskDefinition,
  TaskDefinitionDetail,
  TaskDefinitionRevision,
} from './task-definitions-types';

export const ACCOUNT_ID = '000000000000';
export const EXECUTION_ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/ecsTaskExecutionRole`;
export const REGISTERED_AT = '2026-12-08T09:30:00.000Z';

export function taskDefinitionArn(family: string, revision: number): string {
  return `arn:aws:ecs:us-east-1:${ACCOUNT_ID}:task-definition/${family}:${revision}`;
}

export function revisionApiUrl(family: string, revision: number, suffix = ''): string {
  return `/api/ecs/task-definitions/${encodeURIComponent(family)}/${revision}${suffix}`;
}

/** A Fargate revision as DescribeTaskDefinition returns it. */
export function describedTaskDefinition(
  family: string,
  revision: number,
  overrides: Partial<TaskDefinition> = {},
): TaskDefinition {
  return {
    taskDefinitionArn: taskDefinitionArn(family, revision),
    family,
    revision,
    status: 'ACTIVE',
    networkMode: 'awsvpc',
    requiresCompatibilities: ['FARGATE'],
    compatibilities: ['EC2', 'FARGATE'],
    runtimePlatform: { operatingSystemFamily: 'LINUX', cpuArchitecture: 'X86_64' },
    cpu: '1024',
    memory: '3072',
    executionRoleArn: EXECUTION_ROLE_ARN,
    registeredAt: REGISTERED_AT,
    containerDefinitions: [
      {
        name: 'Main',
        image: 'nginx:latest',
        essential: true,
        portMappings: [{ containerPort: 80, protocol: 'tcp', name: 'main-80-tcp' }],
        logConfiguration: {
          logDriver: 'awslogs',
          options: {
            'awslogs-group': `/ecs/${family}`,
            'awslogs-region': 'us-east-1',
            'awslogs-stream-prefix': 'ecs',
          },
        },
      },
    ],
    ...overrides,
  };
}

export function revisionDetail(
  family: string,
  revision: number,
  overrides: Partial<TaskDefinition> = {},
  tags: Record<string, string> = {},
): TaskDefinitionDetail {
  return { taskDefinition: describedTaskDefinition(family, revision, overrides), tags };
}

export function revisionSummary(
  family: string,
  revision: number,
  status: TaskDefinitionRevision['status'] = 'ACTIVE',
): TaskDefinitionRevision {
  return {
    revision,
    status,
    taskDefinitionArn: taskDefinitionArn(family, revision),
    registeredAt: REGISTERED_AT,
    deregisteredAt: status === 'ACTIVE' ? null : REGISTERED_AT,
  };
}
