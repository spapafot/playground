import { ApiError, request } from '../../../api/client';
import type {
  ClusterOption,
  EcrRepositoryOption,
  FamilyStatusFilter,
  RegisterTaskDefinitionInput,
  RoleOption,
  TaskDefinition,
  TaskDefinitionDetail,
  TaskDefinitionFamily,
  TaskDefinitionRevision,
} from './task-definitions-types';

const HTTP_CONFLICT = 409;

/** The role the console's "Create default role" makes, with the AWS managed policy attached. */
export const DEFAULT_EXECUTION_ROLE_NAME = 'ecsTaskExecutionRole';
export const EXECUTION_ROLE_POLICY_ARN =
  'arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy';
const ECS_TASKS_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { Service: 'ecs-tasks.amazonaws.com' },
      Action: 'sts:AssumeRole',
    },
  ],
});

function familyApiPath(family: string): string {
  return `/ecs/task-definitions/${encodeURIComponent(family)}`;
}

function revisionApiPath(family: string, revision: number): string {
  return `${familyApiPath(family)}/${revision}`;
}

async function getRole(roleName: string): Promise<RoleOption> {
  const body = await request<{ role: RoleOption }>(`/iam/roles/${encodeURIComponent(roleName)}`);
  return { roleName: body.role.roleName, arn: body.role.arn };
}

export const taskDefinitionsApi = {
  listFamilies: async (status: FamilyStatusFilter): Promise<TaskDefinitionFamily[]> =>
    (await request<{ families: TaskDefinitionFamily[] }>(`/ecs/task-definitions?status=${status}`))
      .families,

  listRevisions: async (family: string): Promise<TaskDefinitionRevision[]> =>
    (await request<{ revisions: TaskDefinitionRevision[] }>(familyApiPath(family))).revisions,

  getRevision: (family: string, revision: number): Promise<TaskDefinitionDetail> =>
    request<TaskDefinitionDetail>(revisionApiPath(family, revision)),

  /**
   * The create pages register as the console's log auto-configuration does: the API creates the
   * awslogs log groups first, because AWS's default execution role may not create them.
   */
  register: (input: RegisterTaskDefinitionInput): Promise<TaskDefinitionDetail> =>
    request<TaskDefinitionDetail>('/ecs/task-definitions?createLogGroups=true', {
      method: 'POST',
      body: input,
    }),

  deregister: async (family: string, revision: number): Promise<TaskDefinition> =>
    (
      await request<{ taskDefinition: TaskDefinition }>(
        `${revisionApiPath(family, revision)}/deregister`,
        { method: 'POST' },
      )
    ).taskDefinition,

  deleteRevision: (family: string, revision: number): Promise<void> =>
    request<void>(revisionApiPath(family, revision), { method: 'DELETE' }),

  setTags: (family: string, revision: number, tags: Record<string, string>): Promise<void> =>
    request<void>(`${revisionApiPath(family, revision)}/tags`, { method: 'PUT', body: { tags } }),

  /** The clusters area's list, for the Deploy dialog. */
  listClusters: async (): Promise<ClusterOption[]> =>
    (await request<{ clusters: ClusterOption[] }>('/ecs/clusters')).clusters.map(
      ({ clusterName, status }) => ({ clusterName, status }),
    ),

  /** IAM roles for the task role and task execution role selects. */
  listRoles: async (): Promise<RoleOption[]> =>
    (await request<{ roles: RoleOption[] }>('/iam/roles')).roles.map(({ roleName, arn }) => ({
      roleName,
      arn,
    })),

  /**
   * Creates ecsTaskExecutionRole as the console's "Create default role" does. A role created
   * meanwhile by someone else is used as it is.
   */
  createDefaultExecutionRole: async (): Promise<RoleOption> => {
    try {
      const body = await request<{ role: RoleOption }>('/iam/roles', {
        method: 'POST',
        body: {
          roleName: DEFAULT_EXECUTION_ROLE_NAME,
          trustPolicy: ECS_TASKS_TRUST_POLICY,
          policyArns: [EXECUTION_ROLE_POLICY_ARN],
        },
      });
      return { roleName: body.role.roleName, arn: body.role.arn };
    } catch (error) {
      if (error instanceof ApiError && error.status === HTTP_CONFLICT) {
        return getRole(DEFAULT_EXECUTION_ROLE_NAME);
      }
      throw error;
    }
  },

  listEcrRepositories: async (): Promise<EcrRepositoryOption[]> => {
    const body = await request<{
      repositories: { name: string; uri: string; emulatorUri: string | null }[];
    }>('/ecr/repositories');
    // A task definition names the image by the registry URI ECS knows, not the docker host
    return body.repositories.map(({ name, uri, emulatorUri }) => ({
      name,
      uri: emulatorUri ?? uri,
    }));
  },

  listEcrImageTags: async (repositoryName: string): Promise<string[]> => {
    const body = await request<{ images: { tags: string[] }[] }>(
      `/ecr/repositories/${encodeURIComponent(repositoryName)}/images`,
    );
    return body.images.flatMap((image) => image.tags);
  },
};
