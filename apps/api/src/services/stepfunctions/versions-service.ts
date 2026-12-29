import { isDeepStrictEqual } from 'node:util';
import {
  CreateStateMachineAliasCommand,
  DeleteStateMachineAliasCommand,
  DeleteStateMachineVersionCommand,
  DescribeStateMachineAliasCommand,
  type DescribeStateMachineAliasCommandOutput,
  DescribeStateMachineCommand,
  ListExecutionsCommand,
  ListStateMachineAliasesCommand,
  ListStateMachineVersionsCommand,
  PublishStateMachineVersionCommand,
  type RoutingConfigurationListItem,
  UpdateStateMachineAliasCommand,
} from '@aws-sdk/client-sfn';
import { changedSinceOpenedError } from '../shared/loaded-state.js';
import { readEach } from '../shared/read-each.js';
import {
  lastArnPart,
  stateMachineArn,
  type StepFunctionsContext,
  toIso,
  unlessGone,
} from './stepfunctions-common.js';
import { type StateMachineSettings, toSettings } from './stepfunctions-service.js';

const PAGE_SIZE = 1000;

export interface VersionDto {
  /** The version number, for example "3". */
  version: string;
  arn: string;
  description: string;
  createdAt: string | null;
  /** The start of the newest execution. Null for none, and for an Express state machine. */
  lastExecutedAt: string | null;
}

export interface VersionDetailDto extends Omit<VersionDto, 'lastExecutedAt'>, StateMachineSettings {
  type: string;
}

/** Sends a share of the executions, in percent, to a version. */
export interface AliasRoute {
  version: string;
  weight: number;
}

export interface AliasDto {
  name: string;
  arn: string;
  description: string;
  /** One or two versions whose weights add up to 100. */
  routes: AliasRoute[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateAliasInput {
  name: string;
  description: string;
  routes: AliasRoute[];
}

export interface UpdateAliasInput {
  description?: string;
  routes?: AliasRoute[];
  /** The routes that the form was opened with. */
  loadedRoutes?: AliasRoute[];
}

async function lastExecutionStart(
  context: StepFunctionsContext,
  versionArn: string,
): Promise<string | null> {
  try {
    const { executions } = await context
      .sfn()
      .send(new ListExecutionsCommand({ stateMachineArn: versionArn, maxResults: 1 }));
    return toIso(executions?.[0]?.startDate);
  } catch (error) {
    // An Express state machine keeps no list of its executions
    if (error instanceof Error && error.name === 'StateMachineTypeNotSupported') return null;
    throw error;
  }
}

export async function listVersions(
  context: StepFunctionsContext,
  name: string,
): Promise<VersionDto[]> {
  const arn = await stateMachineArn(context, name);
  const items: Array<{ arn: string; createdAt: string | null }> = [];
  let nextToken: string | undefined;
  do {
    const page = await context.sfn().send(
      new ListStateMachineVersionsCommand({
        stateMachineArn: arn,
        maxResults: PAGE_SIZE,
        nextToken,
      }),
    );
    for (const { stateMachineVersionArn, creationDate } of page.stateMachineVersions ?? []) {
      items.push({ arn: stateMachineVersionArn ?? '', createdAt: toIso(creationDate) });
    }
    nextToken = page.nextToken;
  } while (nextToken);

  const versions = await readEach(items, (item) =>
    unlessGone(async () => {
      const [{ description }, lastExecutedAt] = await Promise.all([
        context.sfn().send(
          new DescribeStateMachineCommand({
            stateMachineArn: item.arn,
            includedData: 'METADATA_ONLY',
          }),
        ),
        lastExecutionStart(context, item.arn),
      ]);
      return {
        ...item,
        version: lastArnPart(item.arn),
        description: description ?? '',
        lastExecutedAt,
      };
    }),
  );
  return versions.filter((version) => version !== null);
}

export async function getVersion(
  context: StepFunctionsContext,
  name: string,
  version: string,
): Promise<VersionDetailDto> {
  const arn = await stateMachineArn(context, name, version);
  const described = await context
    .sfn()
    .send(new DescribeStateMachineCommand({ stateMachineArn: arn }));
  return {
    version,
    arn,
    description: described.description ?? '',
    createdAt: toIso(described.creationDate),
    type: described.type ?? 'STANDARD',
    ...toSettings(described),
  };
}

/** Without a change since the last version, Step Functions answers that version again. */
export async function publishVersion(
  context: StepFunctionsContext,
  name: string,
  description: string,
): Promise<Pick<VersionDto, 'version' | 'arn' | 'createdAt'>> {
  const { stateMachineVersionArn: arn = '', creationDate } = await context.sfn().send(
    new PublishStateMachineVersionCommand({
      stateMachineArn: await stateMachineArn(context, name),
      description: description || undefined,
    }),
  );
  return { version: lastArnPart(arn), arn, createdAt: toIso(creationDate) };
}

export async function deleteVersion(
  context: StepFunctionsContext,
  name: string,
  version: string,
): Promise<void> {
  await context.sfn().send(
    new DeleteStateMachineVersionCommand({
      stateMachineVersionArn: await stateMachineArn(context, name, version),
    }),
  );
}

function toRoutes(configuration: RoutingConfigurationListItem[] | undefined): AliasRoute[] {
  return (configuration ?? []).map(({ stateMachineVersionArn, weight }) => ({
    version: lastArnPart(stateMachineVersionArn ?? ''),
    weight: weight ?? 0,
  }));
}

function toAlias(alias: DescribeStateMachineAliasCommandOutput): AliasDto {
  return {
    name: alias.name ?? '',
    arn: alias.stateMachineAliasArn ?? '',
    description: alias.description ?? '',
    routes: toRoutes(alias.routingConfiguration),
    createdAt: toIso(alias.creationDate),
    updatedAt: toIso(alias.updateDate),
  };
}

async function describeAlias(context: StepFunctionsContext, arn: string): Promise<AliasDto> {
  return toAlias(
    await context.sfn().send(new DescribeStateMachineAliasCommand({ stateMachineAliasArn: arn })),
  );
}

export async function getAlias(
  context: StepFunctionsContext,
  name: string,
  alias: string,
): Promise<AliasDto> {
  return describeAlias(context, await stateMachineArn(context, name, alias));
}

export async function listAliases(
  context: StepFunctionsContext,
  name: string,
): Promise<AliasDto[]> {
  const arn = await stateMachineArn(context, name);
  const aliasArns: string[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.sfn().send(
      new ListStateMachineAliasesCommand({
        stateMachineArn: arn,
        maxResults: PAGE_SIZE,
        nextToken,
      }),
    );
    for (const { stateMachineAliasArn } of page.stateMachineAliases ?? []) {
      aliasArns.push(stateMachineAliasArn ?? '');
    }
    nextToken = page.nextToken;
  } while (nextToken);
  const aliases = await readEach(aliasArns, (aliasArn) =>
    unlessGone(() => describeAlias(context, aliasArn)),
  );
  return aliases.filter((alias) => alias !== null);
}

async function toRoutingConfiguration(
  context: StepFunctionsContext,
  name: string,
  routes: AliasRoute[],
): Promise<RoutingConfigurationListItem[]> {
  const arn = await stateMachineArn(context, name);
  return routes.map(({ version, weight }) => ({
    stateMachineVersionArn: `${arn}:${version}`,
    weight,
  }));
}

export async function createAlias(
  context: StepFunctionsContext,
  name: string,
  { name: alias, description, routes }: CreateAliasInput,
): Promise<{ name: string }> {
  await context.sfn().send(
    new CreateStateMachineAliasCommand({
      name: alias,
      description: description || undefined,
      routingConfiguration: await toRoutingConfiguration(context, name, routes),
    }),
  );
  return { name: alias };
}

export async function updateAlias(
  context: StepFunctionsContext,
  name: string,
  alias: string,
  { description, routes, loadedRoutes }: UpdateAliasInput,
): Promise<void> {
  const arn = await stateMachineArn(context, name, alias);
  if (routes && loadedRoutes) {
    const { routes: stored } = await describeAlias(context, arn);
    if (!isDeepStrictEqual(stored, loadedRoutes) && !isDeepStrictEqual(stored, routes)) {
      throw changedSinceOpenedError(`The routing of the alias ${alias}`);
    }
  }
  await context.sfn().send(
    new UpdateStateMachineAliasCommand({
      stateMachineAliasArn: arn,
      description,
      routingConfiguration: routes && (await toRoutingConfiguration(context, name, routes)),
    }),
  );
}

export async function deleteAlias(
  context: StepFunctionsContext,
  name: string,
  alias: string,
): Promise<void> {
  await context.sfn().send(
    new DeleteStateMachineAliasCommand({
      stateMachineAliasArn: await stateMachineArn(context, name, alias),
    }),
  );
}
