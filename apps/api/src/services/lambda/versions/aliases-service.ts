import {
  type AliasConfiguration,
  CreateAliasCommand,
  DeleteAliasCommand,
  GetAliasCommand,
  UpdateAliasCommand,
  paginateListAliases,
} from '@aws-sdk/client-lambda';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { LambdaContext } from '../lambda-context.js';

const PERCENT = 100;

export interface FunctionAlias {
  name: string;
  aliasArn: string;
  functionVersion: string;
  description: string;
  /** Extra version and its share of the traffic in percent, for weighted aliases. */
  additionalVersionWeights: Record<string, number>;
  revisionId: string | null;
}

export interface AliasInput {
  functionVersion: string;
  description?: string;
  /** A second version and the percentage of invocations it receives. */
  additionalVersion?: { version: string; weight: number };
}

export interface CreateAliasInput extends AliasInput {
  name: string;
}

/** What is left out stays as it is. */
export interface UpdateAliasInput {
  functionVersion?: string;
  description?: string;
  /** Null for an alias that points to one version only. */
  additionalVersion?: AliasInput['additionalVersion'] | null;
  /** The weights that the form was opened with, to refuse a save from older ones. */
  loaded?: Pick<FunctionAlias, 'additionalVersionWeights'>;
}

export function toFunctionAlias(alias: AliasConfiguration): FunctionAlias {
  const weights = alias.RoutingConfig?.AdditionalVersionWeights ?? {};
  return {
    name: alias.Name ?? '',
    aliasArn: alias.AliasArn ?? '',
    functionVersion: alias.FunctionVersion ?? '',
    description: alias.Description ?? '',
    additionalVersionWeights: Object.fromEntries(
      Object.entries(weights).map(([version, weight]) => [version, Math.round(weight * PERCENT)]),
    ),
    revisionId: alias.RevisionId ?? null,
  };
}

function routingConfig(additionalVersion: UpdateAliasInput['additionalVersion']) {
  if (!additionalVersion) return { AdditionalVersionWeights: {} };
  return {
    AdditionalVersionWeights: { [additionalVersion.version]: additionalVersion.weight / PERCENT },
  };
}

export async function listAliases(
  context: LambdaContext,
  functionName: string,
): Promise<FunctionAlias[]> {
  const aliases: FunctionAlias[] = [];
  const paginator = paginateListAliases(
    { client: context.lambda() },
    { FunctionName: functionName },
  );
  for await (const page of paginator) {
    aliases.push(...(page.Aliases ?? []).map(toFunctionAlias));
  }
  return aliases;
}

export async function getAlias(
  context: LambdaContext,
  functionName: string,
  aliasName: string,
): Promise<FunctionAlias> {
  const alias = await context
    .lambda()
    .send(new GetAliasCommand({ FunctionName: functionName, Name: aliasName }));
  return toFunctionAlias(alias);
}

export async function createAlias(
  context: LambdaContext,
  functionName: string,
  input: CreateAliasInput,
): Promise<FunctionAlias> {
  const alias = await context.lambda().send(
    new CreateAliasCommand({
      FunctionName: functionName,
      Name: input.name,
      FunctionVersion: input.functionVersion,
      Description: input.description,
      RoutingConfig: input.additionalVersion ? routingConfig(input.additionalVersion) : undefined,
    }),
  );
  return toFunctionAlias(alias);
}

export async function updateAlias(
  context: LambdaContext,
  functionName: string,
  aliasName: string,
  input: UpdateAliasInput,
): Promise<FunctionAlias> {
  // The version and its weight belong together, and Lambda replaces both
  if (input.additionalVersion !== undefined && input.loaded) {
    const { additionalVersionWeights } = await getAlias(context, functionName, aliasName);
    assertLoadedState(
      `The weighted version of the alias ${aliasName}`,
      input.loaded.additionalVersionWeights,
      additionalVersionWeights,
    );
  }
  const alias = await context.lambda().send(
    new UpdateAliasCommand({
      FunctionName: functionName,
      Name: aliasName,
      FunctionVersion: input.functionVersion,
      Description: input.description,
      RoutingConfig:
        input.additionalVersion === undefined ? undefined : routingConfig(input.additionalVersion),
    }),
  );
  return toFunctionAlias(alias);
}

export async function deleteAlias(
  context: LambdaContext,
  functionName: string,
  aliasName: string,
): Promise<void> {
  await context
    .lambda()
    .send(new DeleteAliasCommand({ FunctionName: functionName, Name: aliasName }));
}
