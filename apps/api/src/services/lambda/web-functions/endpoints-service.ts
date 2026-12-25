import {
  CreateWebFunctionEndpointCommand,
  DeleteWebFunctionEndpointCommand,
  GetWebFunctionEndpointCommand,
  UpdateWebFunctionEndpointCommand,
} from '@aws-sdk/client-lambda-web';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  toEndpointDetail,
  toEndpointSummary,
  type RevisionWeight,
  type WebEndpointDetail,
  type WebEndpointSummary,
} from './web-mappers.js';

export interface EndpointSettings {
  description?: string;
  authType: 'ApplicationManaged' | 'IamAuth';
  autoDeploymentMode: 'Disabled' | 'LatestRevision';
  /** Left out, a new endpoint serves the latest revision. */
  revisionWeights?: RevisionWeight[];
  /** Requests per second. Left out, an update keeps the limit; null removes it. */
  rateLimit?: number | null;
  /** Left out, an update keeps the limit; null removes it. */
  maxEnvironments?: number | null;
}

export interface CreateEndpointInput extends EndpointSettings {
  name: string;
}

/** What is left out stays as it is. */
export interface UpdateEndpointInput extends Partial<EndpointSettings> {
  /** The weights that the form was opened with, to refuse a save from older ones. */
  loaded?: Pick<WebEndpointDetail, 'revisionWeights'>;
}

/** An empty config removes its limit, while a missing one keeps it. */
function toLimits(settings: Pick<EndpointSettings, 'rateLimit' | 'maxEnvironments'>) {
  return {
    throttleConfig:
      settings.rateLimit === undefined ? undefined : { rateLimit: settings.rateLimit ?? undefined },
    scalingConfig:
      settings.maxEnvironments === undefined
        ? undefined
        : { maxEnvironments: settings.maxEnvironments ?? undefined },
  };
}

export async function getWebEndpoint(
  context: LambdaContext,
  functionName: string,
  endpointName: string,
): Promise<WebEndpointDetail> {
  const endpoint = await context
    .lambdaWeb()
    .send(new GetWebFunctionEndpointCommand({ functionName, endpointName }));
  return toEndpointDetail(endpoint);
}

export async function createWebEndpoint(
  context: LambdaContext,
  functionName: string,
  input: CreateEndpointInput,
): Promise<WebEndpointSummary> {
  const endpoint = await context.lambdaWeb().send(
    new CreateWebFunctionEndpointCommand({
      functionName,
      endpointName: input.name,
      description: input.description,
      // The emulator serves one Region, so every endpoint is a home Region endpoint
      endpointType: 'HomeRegion',
      authType: input.authType,
      autoDeploymentMode: input.autoDeploymentMode,
      revisionWeights: input.revisionWeights,
      ...toLimits(input),
    }),
  );
  return toEndpointSummary(endpoint);
}

export async function updateWebEndpoint(
  context: LambdaContext,
  functionName: string,
  endpointName: string,
  { loaded, ...settings }: UpdateEndpointInput,
): Promise<void> {
  // The weights are one split of the traffic, which the service replaces
  if (settings.revisionWeights && loaded) {
    const { revisionWeights } = await getWebEndpoint(context, functionName, endpointName);
    assertLoadedState(
      `The revision weights of ${endpointName}`,
      loaded.revisionWeights,
      revisionWeights,
    );
  }
  await context.lambdaWeb().send(
    new UpdateWebFunctionEndpointCommand({
      functionName,
      endpointName,
      description: settings.description,
      authType: settings.authType,
      autoDeploymentMode: settings.autoDeploymentMode,
      revisionWeights: settings.revisionWeights,
      ...toLimits(settings),
    }),
  );
}

export async function deleteWebEndpoint(
  context: LambdaContext,
  functionName: string,
  endpointName: string,
): Promise<void> {
  await context
    .lambdaWeb()
    .send(new DeleteWebFunctionEndpointCommand({ functionName, endpointName }));
}
