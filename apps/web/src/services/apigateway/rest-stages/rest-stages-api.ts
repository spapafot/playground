import { request } from '../../../api/client';
import { restApiApiPath } from '../apigateway-api';
import type {
  CanaryInput,
  CreateStageInput,
  RestDeployment,
  RestStageDetail,
  StageSettingsInput,
} from './rest-stages-types';

function stagePath(apiId: string, stageName: string): string {
  return `${restApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}`;
}

async function sendStage(
  path: string,
  method: 'PUT' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<RestStageDetail> {
  return (await request<{ stage: RestStageDetail }>(path, { method, body })).stage;
}

export const restStagesApi = {
  get: async (apiId: string, stageName: string): Promise<RestStageDetail> =>
    (await request<{ stage: RestStageDetail }>(stagePath(apiId, stageName))).stage,
  create: (apiId: string, input: CreateStageInput): Promise<RestStageDetail> =>
    sendStage(`${restApiApiPath(apiId)}/stages`, 'POST', input),
  updateSettings: (apiId: string, stageName: string, input: StageSettingsInput) =>
    sendStage(`${stagePath(apiId, stageName)}/settings`, 'PUT', input),
  updateVariables: (apiId: string, stageName: string, variables: Record<string, string>) =>
    sendStage(`${stagePath(apiId, stageName)}/variables`, 'PUT', { variables }),
  changeDeployment: (apiId: string, stageName: string, deploymentId: string) =>
    sendStage(`${stagePath(apiId, stageName)}/deployment`, 'PUT', { deploymentId }),
  saveCanary: (apiId: string, stageName: string, input: CanaryInput) =>
    sendStage(`${stagePath(apiId, stageName)}/canary`, 'PUT', input),
  deleteCanary: (apiId: string, stageName: string) =>
    sendStage(`${stagePath(apiId, stageName)}/canary`, 'DELETE'),
  promoteCanary: (apiId: string, stageName: string) =>
    sendStage(`${stagePath(apiId, stageName)}/canary/promote`, 'POST'),
  deployToCanary: async (
    apiId: string,
    stageName: string,
    description: string,
  ): Promise<{ deploymentId: string }> =>
    (
      await request<{ deployment: { deploymentId: string } }>(
        `${stagePath(apiId, stageName)}/canary/deployments`,
        { method: 'POST', body: { description } },
      )
    ).deployment,
  listDeployments: async (apiId: string): Promise<RestDeployment[]> =>
    (await request<{ deployments: RestDeployment[] }>(`${restApiApiPath(apiId)}/deployments`))
      .deployments,
  deleteDeployment: (apiId: string, deploymentId: string): Promise<void> =>
    request<void>(`${restApiApiPath(apiId)}/deployments/${encodeURIComponent(deploymentId)}`, {
      method: 'DELETE',
    }),
};
