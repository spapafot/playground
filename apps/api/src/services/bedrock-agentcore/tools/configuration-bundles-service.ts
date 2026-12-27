import {
  type ComponentConfiguration,
  type ConfigurationBundleSummary,
  type ConfigurationBundleVersionSummary,
  CreateConfigurationBundleCommand,
  DeleteConfigurationBundleCommand,
  GetConfigurationBundleCommand,
  type GetConfigurationBundleResponse,
  GetConfigurationBundleVersionCommand,
  type GetConfigurationBundleVersionResponse,
  ListConfigurationBundlesCommand,
  ListConfigurationBundleVersionsCommand,
  UpdateConfigurationBundleCommand,
  type VersionLineageMetadata,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { fromJsonText, toJsonText } from '../../shared/exact-json.js';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { type TagMap, tagsOrNone } from '../shared/tags-service.js';
import { toIsoString, withQuotedBundleTimestamps } from './tools-format.js';

export interface BundleComponentDto {
  /** The component identifier, an ARN such as a gateway's. */
  id: string;
  /** The JSON text, because a page cannot hold every number of it. */
  configuration: string;
}

export interface ConfigurationBundleSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  createdAt: string | null;
}

export interface BundleLineageDto {
  branchName: string | null;
  commitMessage: string | null;
  parentVersionIds: string[];
  createdByName: string | null;
  createdByArn: string | null;
}

export interface ConfigurationBundleDto extends ConfigurationBundleSummaryDto {
  /** The current version. */
  versionId: string | null;
  components: BundleComponentDto[];
  updatedAt: string | null;
  lineage: BundleLineageDto;
}

export interface BundleVersionSummaryDto {
  versionId: string;
  versionCreatedAt: string | null;
  lineage: BundleLineageDto;
}

export interface ConfigurationBundleVersionDto extends BundleVersionSummaryDto {
  bundleId: string;
  components: BundleComponentDto[];
}

export interface BundleComponentInput {
  id: string;
  /** The text of a JSON object. */
  configuration: string;
}

export interface CreateConfigurationBundleInput {
  name: string;
  description?: string;
  commitMessage?: string;
  components: BundleComponentInput[];
  tags?: TagMap;
}

/** Only what the user changed; the other components stay as they are. */
export interface UpdateConfigurationBundleInput {
  name?: string;
  description?: string;
  commitMessage: string;
  components?: { set: BundleComponentInput[]; remove: string[] };
  /** The version that the page was opened with. Every change makes a new one. */
  loaded?: { versionId: string | null };
}

function toComponentDtos(
  components: Record<string, ComponentConfiguration> | undefined,
): BundleComponentDto[] {
  return Object.entries(components ?? {}).map(([id, component]) => ({
    id,
    configuration: toJsonText(component.configuration ?? null),
  }));
}

function toLineageDto(lineage: VersionLineageMetadata | undefined): BundleLineageDto {
  return {
    branchName: lineage?.branchName ?? null,
    commitMessage: lineage?.commitMessage ?? null,
    parentVersionIds: lineage?.parentVersionIds ?? [],
    createdByName: lineage?.createdBy?.name ?? null,
    createdByArn: lineage?.createdBy?.arn ?? null,
  };
}

export function toConfigurationBundleSummaryDto(
  bundle: ConfigurationBundleSummary | GetConfigurationBundleResponse,
): ConfigurationBundleSummaryDto {
  return {
    id: bundle.bundleId ?? '',
    arn: bundle.bundleArn ?? '',
    name: bundle.bundleName ?? bundle.bundleId ?? '',
    description: bundle.description ?? null,
    createdAt: toIsoString(bundle.createdAt),
  };
}

export function toConfigurationBundleDto(
  bundle: GetConfigurationBundleResponse,
): ConfigurationBundleDto {
  return {
    ...toConfigurationBundleSummaryDto(bundle),
    versionId: bundle.versionId ?? null,
    components: toComponentDtos(bundle.components),
    updatedAt: toIsoString(bundle.updatedAt),
    lineage: toLineageDto(bundle.lineageMetadata),
  };
}

function toBundleVersionSummaryDto(
  version: ConfigurationBundleVersionSummary | GetConfigurationBundleVersionResponse,
): BundleVersionSummaryDto {
  return {
    versionId: version.versionId ?? '',
    versionCreatedAt: toIsoString(version.versionCreatedAt),
    lineage: toLineageDto(version.lineageMetadata),
  };
}

export function toConfigurationBundleVersionDto(
  version: GetConfigurationBundleVersionResponse,
): ConfigurationBundleVersionDto {
  return {
    ...toBundleVersionSummaryDto(version),
    bundleId: version.bundleId ?? '',
    components: toComponentDtos(version.components),
  };
}

export async function listConfigurationBundles(
  context: AgentCoreContext,
): Promise<ConfigurationBundleSummaryDto[]> {
  const bundles: ConfigurationBundleSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListConfigurationBundlesCommand({ nextToken }));
    bundles.push(...(response.bundles ?? []).map(toConfigurationBundleSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return bundles;
}

/** Get and Get version quote their timestamps first, see withQuotedBundleTimestamps. */
export async function getConfigurationBundle(
  context: AgentCoreContext,
  id: string,
): Promise<ConfigurationBundleDto> {
  const response = await context
    .control()
    .send(withQuotedBundleTimestamps(new GetConfigurationBundleCommand({ bundleId: id })));
  return toConfigurationBundleDto(response);
}

/** The versions of every branch, the oldest first. */
export async function listConfigurationBundleVersions(
  context: AgentCoreContext,
  id: string,
): Promise<BundleVersionSummaryDto[]> {
  const versions: BundleVersionSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListConfigurationBundleVersionsCommand({ bundleId: id, nextToken }));
    versions.push(...(response.versions ?? []).map(toBundleVersionSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return versions;
}

export async function getConfigurationBundleVersion(
  context: AgentCoreContext,
  id: string,
  versionId: string,
): Promise<ConfigurationBundleVersionDto> {
  const response = await context
    .control()
    .send(
      withQuotedBundleTimestamps(
        new GetConfigurationBundleVersionCommand({ bundleId: id, versionId }),
      ),
    );
  return toConfigurationBundleVersionDto(response);
}

function toComponents(
  components: readonly BundleComponentInput[],
): Record<string, ComponentConfiguration> {
  return Object.fromEntries(
    components.map(({ id, configuration }) => [
      id,
      { configuration: fromJsonText(configuration) as ComponentConfiguration['configuration'] },
    ]),
  );
}

export async function createConfigurationBundle(
  context: AgentCoreContext,
  input: CreateConfigurationBundleInput,
): Promise<ConfigurationBundleDto> {
  const response = await context.control().send(
    new CreateConfigurationBundleCommand({
      bundleName: input.name,
      description: input.description,
      commitMessage: input.commitMessage,
      components: toComponents(input.components),
      tags: tagsOrNone(input.tags),
    }),
  );
  return getConfigurationBundle(context, response.bundleId ?? '');
}

/** A new version on the branch of the current one. It holds every component, changed or not. */
export async function updateConfigurationBundle(
  context: AgentCoreContext,
  id: string,
  input: UpdateConfigurationBundleInput,
): Promise<ConfigurationBundleDto> {
  const current = await context
    .control()
    .send(withQuotedBundleTimestamps(new GetConfigurationBundleCommand({ bundleId: id })));
  const versionId = current.versionId ?? null;
  assertLoadedState(`Configuration bundle ${current.bundleName}`, input.loaded, { versionId });
  const removed = new Set(input.components?.remove);
  const kept = Object.entries(current.components ?? {}).filter(([key]) => !removed.has(key));
  await context.control().send(
    new UpdateConfigurationBundleCommand({
      bundleId: id,
      bundleName: input.name,
      description: input.description,
      commitMessage: input.commitMessage,
      components: { ...Object.fromEntries(kept), ...toComponents(input.components?.set ?? []) },
      parentVersionIds: versionId ? [versionId] : [],
      branchName: current.lineageMetadata?.branchName,
    }),
  );
  return getConfigurationBundle(context, id);
}

export async function deleteConfigurationBundle(
  context: AgentCoreContext,
  id: string,
): Promise<void> {
  await context.control().send(new DeleteConfigurationBundleCommand({ bundleId: id }));
}
