import {
  CreateDeploymentCommand,
  CreateStageCommand,
  DeleteDeploymentCommand,
  GetDeploymentsCommand,
  GetStageCommand,
  GetStagesCommand,
  type PatchOperation,
  UpdateStageCommand,
} from '@aws-sdk/client-api-gateway';
import { setWebAcl } from '../../ec2/load-balancers/web-acls.js';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { restStageInvokeUrl } from '../rest-apis/rest-api-mappers.js';
import type { MapChanges } from '../rest-methods/method-patches.js';
import {
  type CanaryInput,
  canaryPatches,
  type NewCanaryInput,
  type RestDeployment,
  type RestStageDetail,
  type StageSettingsInput,
  stageSettingsPatches,
  toRestDeployment,
  toRestStageDetail,
  variablePatches,
} from './rest-stage-mappers.js';

export interface CreateStageInput {
  stageName: string;
  deploymentId: string;
  description: string;
  variables: Record<string, string>;
}

export function createRestStagesService(context: ApigatewayContext) {
  const getClient = context.rest;

  function toDetail(restApiId: string, stage: Parameters<typeof toRestStageDetail>[0]) {
    return toRestStageDetail(
      stage,
      restStageInvokeUrl(context.executeApiBaseUrl, restApiId, stage.stageName ?? ''),
    );
  }

  async function getStage(restApiId: string, stageName: string): Promise<RestStageDetail> {
    return toDetail(
      restApiId,
      await getClient().send(new GetStageCommand({ restApiId, stageName })),
    );
  }

  async function patchStage(
    restApiId: string,
    stageName: string,
    patchOperations: PatchOperation[],
  ): Promise<RestStageDetail> {
    if (patchOperations.length === 0) return getStage(restApiId, stageName);
    return toDetail(
      restApiId,
      await getClient().send(new UpdateStageCommand({ restApiId, stageName, patchOperations })),
    );
  }

  async function createStage(restApiId: string, input: CreateStageInput): Promise<RestStageDetail> {
    const stage = await getClient().send(
      new CreateStageCommand({
        restApiId,
        stageName: input.stageName,
        deploymentId: input.deploymentId,
        description: input.description || undefined,
        variables: input.variables,
      }),
    );
    return toDetail(restApiId, stage);
  }

  /** AWS WAF has the web ACL of a stage, so it is a call of its own; it goes first and back. */
  async function updateSettings(
    restApiId: string,
    stageName: string,
    { webAclArn, ...input }: StageSettingsInput,
  ): Promise<RestStageDetail> {
    const current = await getStage(restApiId, stageName);
    const patches = stageSettingsPatches(current, input);
    if (webAclArn === undefined || webAclArn === current.webAclArn) {
      return patchStage(restApiId, stageName, patches);
    }
    const stageArn = `arn:aws:apigateway:${context.region}::/restapis/${restApiId}/stages/${stageName}`;
    return withReportedRollback('Check the web ACL of the stage.', async (onFailure) => {
      await setWebAcl(context.wafv2(), stageArn, webAclArn);
      onFailure(
        () => setWebAcl(context.wafv2(), stageArn, current.webAclArn),
        webAclArn ? 'The stage has the new web ACL.' : 'The stage has no web ACL any more.',
      );
      return patchStage(restApiId, stageName, patches);
    });
  }

  async function updateVariables(
    restApiId: string,
    stageName: string,
    changes: MapChanges<string>,
  ): Promise<RestStageDetail> {
    const current = await getStage(restApiId, stageName);
    return patchStage(
      restApiId,
      stageName,
      variablePatches('/variables', current.variables, changes),
    );
  }

  /** Points the stage at another deployment: the console's rollback in Deployment history. */
  async function changeDeployment(
    restApiId: string,
    stageName: string,
    deploymentId: string,
  ): Promise<RestStageDetail> {
    return patchStage(restApiId, stageName, [
      { op: 'replace', path: '/deploymentId', value: deploymentId },
    ]);
  }

  /** The canary starts on the stage's current deployment. */
  async function createCanary(
    restApiId: string,
    stageName: string,
    input: NewCanaryInput,
  ): Promise<RestStageDetail> {
    const { canary } = await getStage(restApiId, stageName);
    if (canary) throw changedSinceOpenedError('The canary of the stage');
    return patchStage(restApiId, stageName, canaryPatches(null, input));
  }

  /** A canary that was promoted or deleted since is not made again. */
  async function updateCanary(
    restApiId: string,
    stageName: string,
    input: CanaryInput,
  ): Promise<RestStageDetail> {
    const { canary } = await getStage(restApiId, stageName);
    if (!canary) throw changedSinceOpenedError('The canary of the stage');
    return patchStage(restApiId, stageName, canaryPatches(canary, input));
  }

  async function deleteCanary(restApiId: string, stageName: string): Promise<RestStageDetail> {
    return patchStage(restApiId, stageName, [{ op: 'remove', path: '/canarySettings' }]);
  }

  /**
   * Moves the stage to the canary's deployment, takes over the canary's variable overrides and
   * removes the canary, as the console's Promote canary does.
   */
  async function promoteCanary(restApiId: string, stageName: string): Promise<RestStageDetail> {
    const current = await getStage(restApiId, stageName);
    if (!current.canary) return current;
    const operations: PatchOperation[] = [
      ...variablePatches('/variables', current.variables, current.canary.stageVariableOverrides),
      ...(current.canary.deploymentId
        ? [{ op: 'replace' as const, path: '/deploymentId', value: current.canary.deploymentId }]
        : []),
      { op: 'remove', path: '/canarySettings' },
    ];
    return patchStage(restApiId, stageName, operations);
  }

  /** Deploys into the stage's canary, which keeps its traffic share and overrides. */
  async function deployToCanary(
    restApiId: string,
    stageName: string,
    description: string,
  ): Promise<{ deploymentId: string }> {
    const { canary } = await getStage(restApiId, stageName);
    const deployment = await getClient().send(
      new CreateDeploymentCommand({
        restApiId,
        stageName,
        description: description || undefined,
        canarySettings: canary
          ? {
              percentTraffic: canary.percentTraffic,
              stageVariableOverrides: canary.stageVariableOverrides,
              useStageCache: canary.useStageCache,
            }
          : undefined,
      }),
    );
    return { deploymentId: deployment.id ?? '' };
  }

  async function listDeployments(restApiId: string): Promise<RestDeployment[]> {
    const [deployments, stages] = await Promise.all([
      getClient().send(new GetDeploymentsCommand({ restApiId })),
      getClient().send(new GetStagesCommand({ restApiId })),
    ]);
    return (deployments.items ?? [])
      .map((deployment) => toRestDeployment(deployment, stages.item ?? []))
      .sort((first, second) => (second.createdDate ?? '').localeCompare(first.createdDate ?? ''));
  }

  async function deleteDeployment(restApiId: string, deploymentId: string): Promise<void> {
    await getClient().send(new DeleteDeploymentCommand({ restApiId, deploymentId }));
  }

  return {
    getStage,
    createStage,
    updateSettings,
    updateVariables,
    changeDeployment,
    createCanary,
    updateCanary,
    deleteCanary,
    promoteCanary,
    deployToCanary,
    listDeployments,
    deleteDeployment,
  };
}

export type RestStagesService = ReturnType<typeof createRestStagesService>;
