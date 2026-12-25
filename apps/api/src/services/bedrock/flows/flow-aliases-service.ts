import {
  CreateFlowAliasCommand,
  type CreateFlowAliasResponse,
  DeleteFlowAliasCommand,
  type FlowAliasSummary,
  GetFlowAliasCommand,
  ListFlowAliasesCommand,
  UpdateFlowAliasCommand,
} from '@aws-sdk/client-bedrock-agent';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { BedrockContext } from '../bedrock-context.js';
import type { CreateFlowAliasInput, UpdateFlowAliasInput } from './flow-schemas.js';
import { deleteFlowVersion, publishFlowVersion } from './flows-service.js';

/** Bedrock's own alias of the working draft, which the test window runs. */
export const TEST_ALIAS_ID = 'TSTALIASID';

export interface FlowAliasDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  /** The version that the alias points to. */
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export function toFlowAliasDto(alias: FlowAliasSummary | CreateFlowAliasResponse): FlowAliasDto {
  return {
    id: alias.id ?? '',
    arn: alias.arn ?? '',
    name: alias.name ?? '',
    description: alias.description || null,
    version: alias.routingConfiguration?.[0]?.flowVersion ?? '',
    createdAt: alias.createdAt?.toISOString() ?? null,
    updatedAt: alias.updatedAt?.toISOString() ?? null,
  };
}

/** Without Bedrock's test alias, which nobody can change or delete. */
export async function listFlowAliases(
  context: BedrockContext,
  flowId: string,
): Promise<FlowAliasDto[]> {
  const aliases: FlowAliasDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .agent()
      .send(new ListFlowAliasesCommand({ flowIdentifier: flowId, nextToken }));
    aliases.push(...(response.flowAliasSummaries ?? []).map(toFlowAliasDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return aliases.filter(({ id }) => id !== TEST_ALIAS_ID);
}

/** Runs the save of an alias with a version of its own, which goes again when the save fails. */
function withNewVersion<Result>(
  context: BedrockContext,
  flowId: string,
  save: (version: string) => Promise<Result>,
): Promise<Result> {
  return withReportedRollback('Delete the version if you do not need it.', async (onFailure) => {
    const { version } = await publishFlowVersion(context, flowId);
    onFailure(
      () => deleteFlowVersion(context, flowId, version),
      `Version ${version} was published for the alias and could not be deleted again.`,
    );
    return save(version);
  });
}

export async function createFlowAlias(
  context: BedrockContext,
  flowId: string,
  { name, description, version }: CreateFlowAliasInput,
): Promise<FlowAliasDto> {
  const create = async (flowVersion: string) =>
    toFlowAliasDto(
      await context.agent().send(
        new CreateFlowAliasCommand({
          flowIdentifier: flowId,
          name,
          description: description || undefined,
          routingConfiguration: [{ flowVersion }],
        }),
      ),
    );
  return version === undefined ? withNewVersion(context, flowId, create) : create(version);
}

/** UpdateFlowAlias drops what a request leaves out, so the stored alias goes back with the changes. */
export async function updateFlowAlias(
  context: BedrockContext,
  flowId: string,
  aliasId: string,
  { name, description, version, loaded }: UpdateFlowAliasInput,
): Promise<FlowAliasDto> {
  const stored = await context
    .agent()
    .send(new GetFlowAliasCommand({ flowIdentifier: flowId, aliasIdentifier: aliasId }));
  const storedVersion = stored.routingConfiguration?.[0]?.flowVersion;
  const isVersionChangedElsewhere =
    loaded !== undefined && storedVersion !== loaded.version && storedVersion !== version;
  if (version !== undefined && isVersionChangedElsewhere) {
    throw changedSinceOpenedError('The version of the alias');
  }
  const save = async (flowVersion: string | undefined) =>
    toFlowAliasDto(
      await context.agent().send(
        new UpdateFlowAliasCommand({
          flowIdentifier: flowId,
          aliasIdentifier: aliasId,
          name: name ?? stored.name,
          description: (description ?? stored.description) || undefined,
          concurrencyConfiguration: stored.concurrencyConfiguration,
          routingConfiguration: flowVersion ? [{ flowVersion }] : stored.routingConfiguration,
        }),
      ),
    );
  return version === null ? withNewVersion(context, flowId, save) : save(version);
}

export async function deleteFlowAlias(
  context: BedrockContext,
  flowId: string,
  aliasId: string,
): Promise<void> {
  await context
    .agent()
    .send(new DeleteFlowAliasCommand({ flowIdentifier: flowId, aliasIdentifier: aliasId }));
}
