import {
  type CodeSigningConfig as LambdaCodeSigningConfig,
  CreateCodeSigningConfigCommand,
  DeleteCodeSigningConfigCommand,
  DeleteFunctionCodeSigningConfigCommand,
  GetCodeSigningConfigCommand,
  GetFunctionCodeSigningConfigCommand,
  paginateListCodeSigningConfigs,
  paginateListFunctionsByCodeSigningConfig,
  PutFunctionCodeSigningConfigCommand,
  UpdateCodeSigningConfigCommand,
} from '@aws-sdk/client-lambda';
import { normalizeLambdaDate } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

export type UntrustedArtifactPolicy = 'Warn' | 'Enforce';

export interface CodeSigningConfig {
  id: string;
  arn: string;
  description: string;
  /** Versions of signer profiles whose signatures the function accepts. */
  signingProfileVersionArns: string[];
  untrustedArtifactPolicy: UntrustedArtifactPolicy;
  lastModified: string | null;
}

export interface CodeSigningConfigInput {
  description: string;
  signingProfileVersionArns: string[];
  untrustedArtifactPolicy: UntrustedArtifactPolicy;
}

export interface CreateCodeSigningConfigInput extends CodeSigningConfigInput {
  tags: Record<string, string>;
}

export interface CodeSigningConfigDetail extends CodeSigningConfig {
  functionArns: string[];
}

function toCodeSigningConfig(config: LambdaCodeSigningConfig | undefined): CodeSigningConfig {
  return {
    id: config?.CodeSigningConfigId ?? '',
    arn: config?.CodeSigningConfigArn ?? '',
    description: config?.Description ?? '',
    signingProfileVersionArns: config?.AllowedPublishers?.SigningProfileVersionArns ?? [],
    untrustedArtifactPolicy:
      config?.CodeSigningPolicies?.UntrustedArtifactOnDeployment === 'Enforce' ? 'Enforce' : 'Warn',
    lastModified: normalizeLambdaDate(config?.LastModified),
  };
}

function toParameters(input: CodeSigningConfigInput) {
  return {
    Description: input.description,
    AllowedPublishers: { SigningProfileVersionArns: input.signingProfileVersionArns },
    CodeSigningPolicies: { UntrustedArtifactOnDeployment: input.untrustedArtifactPolicy },
  };
}

export async function listCodeSigningConfigs(context: LambdaContext): Promise<CodeSigningConfig[]> {
  const configs: CodeSigningConfig[] = [];
  for await (const page of paginateListCodeSigningConfigs({ client: context.lambda() }, {})) {
    configs.push(...(page.CodeSigningConfigs ?? []).map(toCodeSigningConfig));
  }
  return configs;
}

async function getConfig(context: LambdaContext, arn: string): Promise<CodeSigningConfig> {
  const { CodeSigningConfig: config } = await context
    .lambda()
    .send(new GetCodeSigningConfigCommand({ CodeSigningConfigArn: arn }));
  return toCodeSigningConfig(config);
}

export async function getCodeSigningConfig(
  context: LambdaContext,
  arn: string,
): Promise<CodeSigningConfigDetail> {
  const config = await getConfig(context, arn);
  const functionArns: string[] = [];
  const pages = paginateListFunctionsByCodeSigningConfig(
    { client: context.lambda() },
    { CodeSigningConfigArn: arn },
  );
  for await (const page of pages) functionArns.push(...(page.FunctionArns ?? []));
  return { ...config, functionArns };
}

export async function createCodeSigningConfig(
  context: LambdaContext,
  input: CreateCodeSigningConfigInput,
): Promise<CodeSigningConfig> {
  const { CodeSigningConfig: config } = await context
    .lambda()
    .send(new CreateCodeSigningConfigCommand({ ...toParameters(input), Tags: input.tags }));
  return toCodeSigningConfig(config);
}

export async function updateCodeSigningConfig(
  context: LambdaContext,
  arn: string,
  input: CodeSigningConfigInput,
): Promise<CodeSigningConfig> {
  const { CodeSigningConfig: config } = await context
    .lambda()
    .send(
      new UpdateCodeSigningConfigCommand({ CodeSigningConfigArn: arn, ...toParameters(input) }),
    );
  return toCodeSigningConfig(config);
}

export async function deleteCodeSigningConfig(context: LambdaContext, arn: string): Promise<void> {
  await context.lambda().send(new DeleteCodeSigningConfigCommand({ CodeSigningConfigArn: arn }));
}

/** Null when the function's deployments are not checked. */
export async function getFunctionCodeSigningConfig(
  context: LambdaContext,
  functionName: string,
): Promise<CodeSigningConfig | null> {
  const { CodeSigningConfigArn: arn } = await context
    .lambda()
    .send(new GetFunctionCodeSigningConfigCommand({ FunctionName: functionName }));
  return arn ? getConfig(context, arn) : null;
}

export async function setFunctionCodeSigningConfig(
  context: LambdaContext,
  functionName: string,
  arn: string | null,
): Promise<void> {
  if (arn === null) {
    await context
      .lambda()
      .send(new DeleteFunctionCodeSigningConfigCommand({ FunctionName: functionName }));
    return;
  }
  await context.lambda().send(
    new PutFunctionCodeSigningConfigCommand({
      FunctionName: functionName,
      CodeSigningConfigArn: arn,
    }),
  );
}
