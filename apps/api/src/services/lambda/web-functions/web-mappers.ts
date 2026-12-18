import type {
  CreateWebFunctionResponse,
  GetWebFunctionResponse,
  FunctionEndpointSummary as AwsEndpointSummary,
  GetWebFunctionEndpointResponse,
  GetWebFunctionRevisionResponse,
  FunctionRevisionSummary as AwsRevisionSummary,
  FunctionSummary as AwsFunctionSummary,
} from '@aws-sdk/client-lambda-web';

export interface WebFunctionSummary {
  name: string;
  arn: string;
  state: string;
  stateReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RevisionWeight {
  revisionId: string;
  weight: number;
}

export interface WebRevisionSummary {
  revisionId: string;
  description: string | null;
  state: string;
  stateReason: string | null;
  createdAt: string | null;
}

export interface WebRevisionDetail extends WebRevisionSummary {
  s3Bucket: string | null;
  s3Key: string | null;
  runtime: string | null;
  executionRoleArn: string | null;
  timeoutSeconds: number | null;
  maxConcurrencyPerEnvironment: number | null;
  environment: Record<string, string>;
  networkConnectorArn: string | null;
  logGroup: string | null;
}

export interface WebEndpointSummary {
  name: string;
  description: string | null;
  url: string | null;
  endpointType: string;
  authType: string;
  autoDeploymentMode: string;
  revisionWeights: RevisionWeight[];
  state: string;
  stateReason: string | null;
}

export interface WebEndpointDetail extends WebEndpointSummary {
  rateLimit: number | null;
  maxEnvironments: number | null;
}

export interface WebFunctionDetail extends WebFunctionSummary {
  revisions: WebRevisionSummary[];
  endpoints: WebEndpointSummary[];
}

type AwsFunction = AwsFunctionSummary | CreateWebFunctionResponse | GetWebFunctionResponse;

function iso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

export function toFunctionSummary(webFunction: AwsFunction): WebFunctionSummary {
  return {
    name: webFunction.functionName ?? '',
    arn: webFunction.functionArn ?? '',
    state: webFunction.state ?? 'Pending',
    stateReason: webFunction.stateReason ?? null,
    createdAt: iso(webFunction.createdAt),
    updatedAt: iso(webFunction.updatedAt),
  };
}

export function toRevisionSummary(revision: AwsRevisionSummary): WebRevisionSummary {
  return {
    revisionId: revision.revisionId ?? '',
    description: revision.description ?? null,
    state: revision.state ?? 'Pending',
    stateReason: revision.stateReason ?? null,
    createdAt: iso(revision.createdAt),
  };
}

export function toRevisionDetail(revision: GetWebFunctionRevisionResponse): WebRevisionDetail {
  const s3Object = revision.buildConfig?.codeConfig?.s3Object;
  const service = revision.serviceConfig;
  return {
    ...toRevisionSummary(revision),
    s3Bucket: s3Object?.bucket ?? null,
    s3Key: s3Object?.key ?? null,
    runtime: revision.buildConfig?.runtimeConfig?.runtime ?? null,
    executionRoleArn: service?.executionRoleArn ?? null,
    timeoutSeconds: service?.timeoutSeconds ?? null,
    maxConcurrencyPerEnvironment: service?.maxConcurrencyPerEnvironment ?? null,
    environment: service?.environmentVariables ?? {},
    networkConnectorArn: service?.egressNetworkConnectorArn ?? null,
    logGroup: service?.telemetryConfig?.loggingConfig?.logGroup ?? null,
  };
}

export function toEndpointSummary(
  endpoint: AwsEndpointSummary | GetWebFunctionEndpointResponse,
): WebEndpointSummary {
  return {
    name: endpoint.endpointName ?? '',
    description: endpoint.description ?? null,
    // The emulator serves every endpoint on its own HTTPS port of 127.0.0.1
    url: endpoint.domainName ? `https://${endpoint.domainName}` : null,
    endpointType: endpoint.endpointType ?? 'HomeRegion',
    authType: endpoint.authType ?? 'ApplicationManaged',
    autoDeploymentMode: endpoint.autoDeploymentMode ?? 'Disabled',
    revisionWeights: (endpoint.revisionWeights ?? []).map((weight) => ({
      revisionId: weight.revisionId ?? '',
      weight: weight.weight ?? 0,
    })),
    state: endpoint.state ?? 'Pending',
    stateReason: endpoint.stateReason ?? null,
  };
}

export function toEndpointDetail(endpoint: GetWebFunctionEndpointResponse): WebEndpointDetail {
  return {
    ...toEndpointSummary(endpoint),
    rateLimit: endpoint.throttleConfig?.rateLimit ?? null,
    maxEnvironments: endpoint.scalingConfig?.maxEnvironments ?? null,
  };
}
