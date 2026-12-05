import {
  type ComponentConfiguration,
  type ConfigurationBundleSummary,
  CreateConfigurationBundleCommand,
  DeleteConfigurationBundleCommand,
  GetConfigurationBundleCommand,
  type GetConfigurationBundleResponse,
  GetConfigurationBundleVersionCommand,
  type GetConfigurationBundleVersionResponse,
  ListConfigurationBundlesCommand,
  type VersionLineageMetadata,
} from '@aws-sdk/client-bedrock-agentcore-control';
import type { AgentCoreContext } from '../agentcore-context.js';
import { toIsoString, withQuotedBundleTimestamps } from './tools-format.js';

export interface BundleComponentDto {
  /** The component identifier, an ARN such as a gateway's. */
  id: string;
  configuration: unknown;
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

export interface ConfigurationBundleVersionDto {
  bundleId: string;
  versionId: string;
  components: BundleComponentDto[];
  versionCreatedAt: string | null;
  lineage: BundleLineageDto;
}

/** A component's configuration: a JSON document. */
export type BundleConfiguration = NonNullable<ComponentConfiguration['configuration']>;

export interface BundleComponentInput {
  id: string;
  configuration: BundleConfiguration;
}

export interface CreateConfigurationBundleInput {
  name: string;
  description?: string;
  commitMessage?: string;
  components: BundleComponentInput[];
}

function toComponentDtos(
  components: Record<string, ComponentConfiguration> | undefined,
): BundleComponentDto[] {
  return Object.entries(components ?? {}).map(([id, component]) => ({
    id,
    configuration: component.configuration ?? null,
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

export function toConfigurationBundleVersionDto(
  version: GetConfigurationBundleVersionResponse,
): ConfigurationBundleVersionDto {
  return {
    bundleId: version.bundleId ?? '',
    versionId: version.versionId ?? '',
    components: toComponentDtos(version.components),
    versionCreatedAt: toIsoString(version.versionCreatedAt),
    lineage: toLineageDto(version.lineageMetadata),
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

/** ListConfigurationBundleVersions is a stub, so a version can only be read by its id. */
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

export async function createConfigurationBundle(
  context: AgentCoreContext,
  input: CreateConfigurationBundleInput,
): Promise<ConfigurationBundleDto> {
  const components: Record<string, ComponentConfiguration> = {};
  for (const component of input.components) {
    components[component.id] = { configuration: component.configuration };
  }
  const response = await context.control().send(
    new CreateConfigurationBundleCommand({
      bundleName: input.name,
      description: input.description,
      commitMessage: input.commitMessage,
      components,
    }),
  );
  return getConfigurationBundle(context, response.bundleId ?? '');
}

export async function deleteConfigurationBundle(
  context: AgentCoreContext,
  id: string,
): Promise<void> {
  await context.control().send(new DeleteConfigurationBundleCommand({ bundleId: id }));
}
