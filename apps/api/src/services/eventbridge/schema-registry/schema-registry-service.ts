import {
  CreateRegistryCommand,
  CreateSchemaCommand,
  DeleteRegistryCommand,
  DeleteSchemaCommand,
  DeleteSchemaVersionCommand,
  DescribeCodeBindingCommand,
  DescribeRegistryCommand,
  DescribeSchemaCommand,
  ExportSchemaCommand,
  GetCodeBindingSourceCommand,
  GetDiscoveredSchemaCommand,
  ListRegistriesCommand,
  ListSchemasCommand,
  ListSchemaVersionsCommand,
  ListTagsForResourceCommand,
  PutCodeBindingCommand,
  SearchSchemasCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateRegistryCommand,
  UpdateSchemaCommand,
} from '@aws-sdk/client-schemas';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { saveTags, type TagMap, type TagsChange } from '../../shared/save-tags.js';
import { emptyToNull } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';

/** The registry of the schemas of AWS events. EventBridge owns it, so it is read only. */
export const AWS_EVENTS_REGISTRY = 'aws.events';
export const SCHEMA_TYPES = ['OpenApi3', 'JSONSchemaDraft4'] as const;
export type SchemaType = (typeof SCHEMA_TYPES)[number];
export const CODE_BINDING_LANGUAGES = ['Java8', 'Python36', 'TypeScript3', 'Go1'] as const;
export type CodeBindingLanguage = (typeof CODE_BINDING_LANGUAGES)[number];

const PAGE_SIZE = 100;
// ExportSchema writes JSON Schema only
const EXPORT_TYPE = 'JSONSchemaDraft4';

export interface RegistrySummary {
  name: string;
  arn: string;
  /** True for the read-only registry of AWS events. */
  isAwsManaged: boolean;
}

export interface RegistryDetail extends RegistrySummary {
  description: string | null;
  tags: Record<string, string>;
}

export interface SchemaSummary {
  name: string;
  registryName: string;
  versionCount: number;
  modifiedAt: string | null;
}

export interface SchemaVersionSummary {
  version: string;
  type: string;
}

export interface SchemaDetail {
  name: string;
  registryName: string;
  /** The registry of AWS events gives its schemas no ARN. */
  arn: string | null;
  description: string | null;
  type: string;
  /** The version shown, the latest unless one was asked for. */
  version: string;
  versionCreatedAt: string | null;
  modifiedAt: string | null;
  content: string;
  versions: SchemaVersionSummary[];
  tags: Record<string, string>;
}

export interface CreateSchemaInput {
  name: string;
  type: SchemaType;
  content: string;
  description?: string;
}

/** Content makes a new version; a description alone changes the schema in place. */
export interface UpdateSchemaInput {
  description?: string;
  type?: SchemaType;
  content?: string;
}

export interface CodeBindingStatus {
  /** CREATE_IN_PROGRESS, CREATE_COMPLETE or CREATE_FAILED. */
  status: string;
  version: string;
}

function toRegistrySummary(name: string | undefined, arn: string | undefined): RegistrySummary {
  const registryName = name ?? '';
  return {
    name: registryName,
    arn: arn ?? '',
    isAwsManaged: registryName === AWS_EVENTS_REGISTRY,
  };
}

export async function listRegistries(context: EventBridgeContext): Promise<RegistrySummary[]> {
  const registries: RegistrySummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .schemas()
      .send(new ListRegistriesCommand({ Limit: PAGE_SIZE, NextToken: nextToken }));
    registries.push(
      ...(page.Registries ?? []).map((registry) =>
        toRegistrySummary(registry.RegistryName, registry.RegistryArn),
      ),
    );
    nextToken = page.NextToken;
  } while (nextToken);
  return registries;
}

export async function getRegistry(
  context: EventBridgeContext,
  name: string,
): Promise<RegistryDetail> {
  const registry = await context
    .schemas()
    .send(new DescribeRegistryCommand({ RegistryName: name }));
  return {
    ...toRegistrySummary(registry.RegistryName, registry.RegistryArn),
    description: emptyToNull(registry.Description),
    tags: registry.Tags ?? {},
  };
}

export async function createRegistry(
  context: EventBridgeContext,
  input: { name: string; description?: string; tags?: Record<string, string> },
): Promise<string> {
  const response = await context.schemas().send(
    new CreateRegistryCommand({
      RegistryName: input.name,
      Description: input.description,
      Tags: input.tags,
    }),
  );
  return response.RegistryArn ?? '';
}

export interface RegistrySettings {
  description?: string;
  tags?: TagMap;
}

/** Saves what changed since `loaded`, in two calls. When the tags fail, the description goes back. */
export async function updateRegistry(
  context: EventBridgeContext,
  name: string,
  edited: RegistrySettings,
  loaded?: RegistrySettings,
): Promise<void> {
  const registry = await getRegistry(context, name);
  const setDescription = (description = '') =>
    context
      .schemas()
      .send(new UpdateRegistryCommand({ RegistryName: name, Description: description }));

  await withReportedRollback('The new description is saved.', async (onFailure) => {
    if (!loaded || edited.description !== loaded.description) {
      await setDescription(edited.description);
      onFailure(() => setDescription(registry.description ?? ''));
    }
    if (edited.tags) {
      await setSchemaTags(context, registry.arn, { tags: edited.tags, loaded: loaded?.tags });
    }
  });
}

/** EventBridge refuses a registry that still holds schemas. */
export async function deleteRegistry(context: EventBridgeContext, name: string): Promise<void> {
  await context.schemas().send(new DeleteRegistryCommand({ RegistryName: name }));
}

export async function listSchemas(
  context: EventBridgeContext,
  registryName: string,
): Promise<SchemaSummary[]> {
  const schemas: SchemaSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.schemas().send(
      new ListSchemasCommand({
        RegistryName: registryName,
        Limit: PAGE_SIZE,
        NextToken: nextToken,
      }),
    );
    schemas.push(
      ...(page.Schemas ?? []).map((schema) => ({
        name: schema.SchemaName ?? '',
        registryName,
        versionCount: schema.VersionCount ?? 0,
        modifiedAt: schema.LastModified?.toISOString() ?? null,
      })),
    );
    nextToken = page.NextToken;
  } while (nextToken);
  return schemas;
}

/** The latest creation date of the versions SearchSchemas returns with each schema. */
function latestCreatedAt(versions: { CreatedDate?: Date }[]): string | null {
  const times = versions.flatMap(({ CreatedDate }) => (CreatedDate ? [CreatedDate.getTime()] : []));
  return times.length > 0 ? new Date(Math.max(...times)).toISOString() : null;
}

/** The schemas of a registry whose name or content holds the keywords. */
export async function searchSchemas(
  context: EventBridgeContext,
  registryName: string,
  keywords: string,
): Promise<SchemaSummary[]> {
  const schemas: SchemaSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.schemas().send(
      new SearchSchemasCommand({
        RegistryName: registryName,
        Keywords: keywords,
        Limit: PAGE_SIZE,
        NextToken: nextToken,
      }),
    );
    schemas.push(
      ...(page.Schemas ?? []).map((schema) => ({
        name: schema.SchemaName ?? '',
        registryName,
        versionCount: schema.SchemaVersions?.length ?? 0,
        modifiedAt: latestCreatedAt(schema.SchemaVersions ?? []),
      })),
    );
    nextToken = page.NextToken;
  } while (nextToken);
  return schemas;
}

async function listVersions(
  context: EventBridgeContext,
  registryName: string,
  schemaName: string,
): Promise<SchemaVersionSummary[]> {
  const versions: SchemaVersionSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.schemas().send(
      new ListSchemaVersionsCommand({
        RegistryName: registryName,
        SchemaName: schemaName,
        NextToken: nextToken,
      }),
    );
    versions.push(
      ...(page.SchemaVersions ?? []).map((version) => ({
        version: version.SchemaVersion ?? '',
        type: version.Type ?? '',
      })),
    );
    nextToken = page.NextToken;
  } while (nextToken);
  return versions;
}

export async function getSchema(
  context: EventBridgeContext,
  registryName: string,
  schemaName: string,
  version: string | undefined,
): Promise<SchemaDetail> {
  const [schema, versions] = await Promise.all([
    context.schemas().send(
      new DescribeSchemaCommand({
        RegistryName: registryName,
        SchemaName: schemaName,
        SchemaVersion: version,
      }),
    ),
    listVersions(context, registryName, schemaName),
  ]);
  return {
    name: schema.SchemaName ?? schemaName,
    registryName,
    arn: emptyToNull(schema.SchemaArn),
    description: emptyToNull(schema.Description),
    type: schema.Type ?? '',
    version: schema.SchemaVersion ?? '',
    versionCreatedAt: schema.VersionCreatedDate?.toISOString() ?? null,
    modifiedAt: schema.LastModified?.toISOString() ?? null,
    content: schema.Content ?? '',
    versions,
    tags: schema.Tags ?? {},
  };
}

export async function createSchema(
  context: EventBridgeContext,
  registryName: string,
  input: CreateSchemaInput,
): Promise<string> {
  const response = await context.schemas().send(
    new CreateSchemaCommand({
      RegistryName: registryName,
      SchemaName: input.name,
      Type: input.type,
      Content: input.content,
      Description: input.description,
    }),
  );
  return response.SchemaVersion ?? '';
}

/** What an edit of a schema started from. The content of a version never changes. */
export interface LoadedSchema {
  version: string;
  description?: string;
}

/**
 * Returns the version the schema has now. New content is refused when somebody else added a
 * version since `loaded`: it would become the newest one without their changes.
 */
export async function updateSchema(
  context: EventBridgeContext,
  registryName: string,
  schemaName: string,
  input: UpdateSchemaInput,
  loaded?: LoadedSchema,
): Promise<string> {
  if (loaded && input.content !== undefined) {
    const { SchemaVersion } = await context
      .schemas()
      .send(new DescribeSchemaCommand({ RegistryName: registryName, SchemaName: schemaName }));
    assertLoadedState(`The schema ${schemaName}`, loaded.version, SchemaVersion);
  }
  // UpdateSchema keeps a description that is left out
  const isDescriptionChanged = !loaded || input.description !== loaded.description;
  const response = await context.schemas().send(
    new UpdateSchemaCommand({
      RegistryName: registryName,
      SchemaName: schemaName,
      Description: isDescriptionChanged ? (input.description ?? '') : undefined,
      Type: input.content === undefined ? undefined : input.type,
      Content: input.content,
    }),
  );
  return response.SchemaVersion ?? '';
}

export async function deleteSchema(
  context: EventBridgeContext,
  registryName: string,
  schemaName: string,
): Promise<void> {
  await context
    .schemas()
    .send(new DeleteSchemaCommand({ RegistryName: registryName, SchemaName: schemaName }));
}

/** EventBridge keeps the last version: the schema itself must be deleted instead. */
export async function deleteSchemaVersion(
  context: EventBridgeContext,
  registryName: string,
  schemaName: string,
  version: string,
): Promise<void> {
  await context.schemas().send(
    new DeleteSchemaVersionCommand({
      RegistryName: registryName,
      SchemaName: schemaName,
      SchemaVersion: version,
    }),
  );
}

/** Saves what the user changed in the tags of a schema or a registry. */
export async function setSchemaTags(
  context: EventBridgeContext,
  resourceArn: string,
  change: TagsChange,
): Promise<void> {
  const { Tags: currentTags = {} } = await context
    .schemas()
    .send(new ListTagsForResourceCommand({ ResourceArn: resourceArn }));
  await saveTags(currentTags, change, {
    remove: (keys) =>
      context.schemas().send(new UntagResourceCommand({ ResourceArn: resourceArn, TagKeys: keys })),
    set: (tags) =>
      context.schemas().send(new TagResourceCommand({ ResourceArn: resourceArn, Tags: tags })),
  });
}

/** A schema of the given type that describes the event, without saving it. */
export async function discoverSchema(
  context: EventBridgeContext,
  event: string,
  type: SchemaType,
): Promise<string> {
  const response = await context
    .schemas()
    .send(new GetDiscoveredSchemaCommand({ Events: [event], Type: type }));
  return response.Content ?? '';
}

/** EventBridge exports only the schemas of AWS events and discovered ones, as JSON Schema. */
export async function exportSchema(
  context: EventBridgeContext,
  registryName: string,
  schemaName: string,
  version: string | undefined,
): Promise<string> {
  const response = await context.schemas().send(
    new ExportSchemaCommand({
      RegistryName: registryName,
      SchemaName: schemaName,
      SchemaVersion: version,
      Type: EXPORT_TYPE,
    }),
  );
  return response.Content ?? '';
}

interface CodeBindingTarget {
  registryName: string;
  schemaName: string;
  language: CodeBindingLanguage;
  version: string | undefined;
}

function codeBindingInput({ registryName, schemaName, language, version }: CodeBindingTarget) {
  return {
    RegistryName: registryName,
    SchemaName: schemaName,
    Language: language,
    SchemaVersion: version,
  };
}

/** Starts generating the code. It is ready once its status is CREATE_COMPLETE. */
export async function generateCodeBinding(
  context: EventBridgeContext,
  target: CodeBindingTarget,
): Promise<CodeBindingStatus> {
  const response = await context
    .schemas()
    .send(new PutCodeBindingCommand(codeBindingInput(target)));
  return { status: response.Status ?? '', version: response.SchemaVersion ?? '' };
}

export async function getCodeBinding(
  context: EventBridgeContext,
  target: CodeBindingTarget,
): Promise<CodeBindingStatus> {
  const response = await context
    .schemas()
    .send(new DescribeCodeBindingCommand(codeBindingInput(target)));
  return { status: response.Status ?? '', version: response.SchemaVersion ?? '' };
}

/** The generated code as a zip archive. */
export async function getCodeBindingSource(
  context: EventBridgeContext,
  target: CodeBindingTarget,
): Promise<Uint8Array> {
  const response = await context
    .schemas()
    .send(new GetCodeBindingSourceCommand(codeBindingInput(target)));
  return response.Body ?? new Uint8Array();
}
