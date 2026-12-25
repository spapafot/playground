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
  ResourceConflictException,
  UpdateCodeSigningConfigCommand,
} from '@aws-sdk/client-lambda';
import { applyListEdit } from '../../shared/loaded-state.js';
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

/** What is left out stays as it is. */
export interface UpdateCodeSigningConfigInput extends Partial<CodeSigningConfigInput> {
  /** The profiles that the form showed: a profile added or removed since then stays that way. */
  loaded?: Pick<CodeSigningConfig, 'signingProfileVersionArns'>;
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

function toParameters(input: Partial<CodeSigningConfigInput>) {
  return {
    Description: input.description,
    AllowedPublishers: input.signingProfileVersionArns && {
      SigningProfileVersionArns: input.signingProfileVersionArns,
    },
    CodeSigningPolicies: input.untrustedArtifactPolicy && {
      UntrustedArtifactOnDeployment: input.untrustedArtifactPolicy,
    },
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
  { loaded, ...input }: UpdateCodeSigningConfigInput,
): Promise<CodeSigningConfig> {
  let signingProfileVersionArns = input.signingProfileVersionArns;
  if (signingProfileVersionArns && loaded) {
    signingProfileVersionArns = applyListEdit(
      (await getConfig(context, arn)).signingProfileVersionArns,
      loaded.signingProfileVersionArns,
      signingProfileVersionArns,
    );
    if (signingProfileVersionArns.length === 0) {
      throw new ResourceConflictException({
        message:
          'The other signing profiles were removed since you opened this page, and a configuration needs at least one. Nothing was saved. Open the page again to see the current profiles.',
        $metadata: { httpStatusCode: 409 },
      });
    }
  }
  const { CodeSigningConfig: config } = await context.lambda().send(
    new UpdateCodeSigningConfigCommand({
      CodeSigningConfigArn: arn,
      ...toParameters({ ...input, signingProfileVersionArns }),
    }),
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
