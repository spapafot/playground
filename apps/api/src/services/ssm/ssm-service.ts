import { setTimeout as delay } from 'node:timers/promises';
import {
  AddTagsToResourceCommand,
  DeleteParametersCommand,
  GetParameterCommand,
  LabelParameterVersionCommand,
  ListTagsForResourceCommand,
  type ParameterMetadata,
  type ParameterStringFilter,
  type ParameterTier,
  type ParameterType,
  PutParameterCommand,
  RemoveTagsFromResourceCommand,
  type SSMClient,
  UnlabelParameterVersionCommand,
  paginateDescribeParameters,
  paginateGetParameterHistory,
} from '@aws-sdk/client-ssm';
import { assertLoadedState } from '../shared/loaded-state.js';
import { saveTags, type TagMap, type TagsChange } from '../shared/save-tags.js';
import { withRollback } from '../shared/with-rollback.js';
import {
  type ParameterDetail,
  type ParameterSummary,
  type ParameterValueDto,
  type ParameterVersionDto,
  SECURE_STRING,
  toParameterDetail,
  toParameterSummary,
  toParameterValue,
  toParameterVersion,
} from './parameter-mappers.js';
import {
  isPublicParameter,
  type PublicParameterService,
  publicServicePath,
  storedName,
} from './parameter-names.js';
import {
  imageNotStoredError,
  invalidLabelsError,
  namingParameter,
  parameterNotFoundError,
} from './ssm-errors.js';

// The most that one page and one delete can hold
const PAGE_SIZE = 50;
const MAX_NAMES_PER_DELETE = 10;
const TAG_RESOURCE_TYPE = 'Parameter';
const IMAGE_DATA_TYPE = 'aws:ec2:image';
// A good image is there after about 25 ms; a bad one never comes
const IMAGE_CHECK_INTERVAL_MS = 100;
const IMAGE_CHECK_ATTEMPTS = 20;

export interface ParameterFilterInput {
  /** Name, Tier, Type, KeyId, DataType, Path or "tag:<key>". */
  key: string;
  option?: string | undefined;
  /** None finds every parameter that has the tag. */
  values?: string[] | undefined;
}

/** A policy in the format of AWS, for example { Type: 'Expiration', Attributes: { Timestamp } }. */
export type ParameterPolicyInput = Record<string, unknown>;

interface ParameterSettings {
  description?: string | undefined;
  tier?: ParameterTier | undefined;
  dataType?: string | undefined;
  keyId?: string | undefined;
  allowedPattern?: string | undefined;
  policies?: ParameterPolicyInput[] | undefined;
}

export interface CreateParameterInput extends ParameterSettings {
  name: string;
  type: ParameterType;
  value: string;
  tags?: TagMap | undefined;
}

export interface UpdateParameterInput extends ParameterSettings {
  /** Without one the new version keeps the value. */
  value?: string | undefined;
  /** What the form was opened with. A parameter that was created again starts at version 1 too. */
  loaded?: { version: number; lastModifiedDate: string | null } | undefined;
}

export interface SavedParameter {
  name: string;
  version: number;
  tier: string | null;
}

export interface UpdatedParameter extends SavedParameter {
  /** A version that another client saved during this save, which this one replaced. */
  replacedVersion: number | null;
}

export interface DeletedParameters {
  deletedNames: string[];
  /** Gone before this delete. */
  missingNames: string[];
  /** What is still there after a call failed that came after a successful one. */
  failure: { names: string[]; message: string } | null;
}

export interface LabelsChange {
  labels: string[];
  /** The labels that the dialog was opened with. */
  loaded: string[];
}

interface ServiceDependencies {
  getClient: () => SSMClient;
  /** Replaced in tests. */
  wait?: (milliseconds: number) => Promise<unknown>;
}

function chunk<Item>(items: readonly Item[], size: number): Item[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_unused, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

function toAwsFilter({ key, option, values }: ParameterFilterInput): ParameterStringFilter {
  return { Key: key, Option: option, Values: values };
}

function toAwsTags(tags: TagMap) {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

function toAwsSettings(settings: ParameterSettings) {
  return {
    Description: settings.description,
    Tier: settings.tier,
    DataType: settings.dataType,
    KeyId: settings.keyId,
    AllowedPattern: settings.allowedPattern,
    // An empty list takes every policy away; without the field they stay
    Policies: settings.policies && JSON.stringify(settings.policies),
  };
}

export function createSsmService({ getClient, wait = delay }: ServiceDependencies) {
  async function describeParameters(
    filters: readonly ParameterFilterInput[],
  ): Promise<ParameterMetadata[]> {
    const parameters: ParameterMetadata[] = [];
    const pages = paginateDescribeParameters(
      { client: getClient(), pageSize: PAGE_SIZE },
      filters.length > 0 ? { ParameterFilters: filters.map(toAwsFilter) } : {},
    );
    for await (const page of pages) parameters.push(...(page.Parameters ?? []));
    return parameters;
  }

  async function findParameter(name: string): Promise<ParameterMetadata | undefined> {
    return (await describeParameters([{ key: 'Name', option: 'Equals', values: [name] }]))[0];
  }

  async function describeParameter(name: string): Promise<ParameterMetadata> {
    const parameter = await findParameter(name);
    if (!parameter) throw parameterNotFoundError(name);
    return parameter;
  }

  async function readValue(
    name: string,
    { version, decrypt }: { version?: number | undefined; decrypt: boolean },
  ): Promise<ParameterValueDto> {
    const { Parameter } = await namingParameter(name, () =>
      getClient().send(
        new GetParameterCommand({
          Name: version === undefined ? name : `${name}:${version}`,
          WithDecryption: decrypt,
        }),
      ),
    );
    return toParameterValue(Parameter);
  }

  /** The first save of an image counts from no parameter, every later one from its last version. */
  async function assertImageStored(name: string, version: number): Promise<void> {
    for (let attempt = 0; attempt < IMAGE_CHECK_ATTEMPTS; attempt += 1) {
      if (((await findParameter(name))?.Version ?? 0) >= version) return;
      await wait(IMAGE_CHECK_INTERVAL_MS);
    }
    throw imageNotStoredError(name);
  }

  async function readTags(name: string): Promise<TagMap> {
    const { TagList } = await namingParameter(name, () =>
      getClient().send(
        new ListTagsForResourceCommand({ ResourceType: TAG_RESOURCE_TYPE, ResourceId: name }),
      ),
    );
    return Object.fromEntries((TagList ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
  }

  async function attachLabels(name: string, version: number, labels: string[]): Promise<void> {
    const { InvalidLabels = [] } = await namingParameter(name, () =>
      getClient().send(
        new LabelParameterVersionCommand({ Name: name, ParameterVersion: version, Labels: labels }),
      ),
    );
    if (InvalidLabels.length > 0) throw invalidLabelsError(InvalidLabels);
  }

  async function listParameters(
    filters: readonly ParameterFilterInput[],
  ): Promise<ParameterSummary[]> {
    // A filter by name or path can also lead to the public parameters, which have their own tab
    return (await describeParameters(filters))
      .map(toParameterSummary)
      .filter((parameter) => !isPublicParameter(parameter.name));
  }

  return {
    listParameters,

    countParameters: async (): Promise<number> => (await listParameters([])).length,

    async listPublicParameters(service: PublicParameterService): Promise<ParameterSummary[]> {
      const path = publicServicePath(service);
      return (await describeParameters([{ key: 'Path', option: 'Recursive', values: [path] }])).map(
        toParameterSummary,
      );
    },

    async getParameter(name: string): Promise<ParameterDetail> {
      const metadata = await describeParameter(name);
      if (metadata.Type === SECURE_STRING) return toParameterDetail(metadata, null);
      // The version keeps the value and the rest from the same save
      const { value } = await readValue(name, { version: metadata.Version, decrypt: false });
      return toParameterDetail(metadata, value);
    },

    /** Of the newest version, or of the one that the page shows. */
    getDecryptedValue: (name: string, version?: number): Promise<ParameterValueDto> =>
      readValue(name, { version, decrypt: true }),

    /** Newest first. */
    async getHistory(name: string): Promise<ParameterVersionDto[]> {
      return namingParameter(name, async () => {
        const versions: ParameterVersionDto[] = [];
        const pages = paginateGetParameterHistory(
          { client: getClient(), pageSize: PAGE_SIZE },
          { Name: name },
        );
        for await (const page of pages) {
          versions.push(...(page.Parameters ?? []).map(toParameterVersion));
        }
        return versions.sort((left, right) => right.version - left.version);
      });
    },

    async createParameter(input: CreateParameterInput): Promise<SavedParameter> {
      const { Version = 1, Tier } = await getClient().send(
        new PutParameterCommand({
          Name: input.name,
          Type: input.type,
          Value: input.value,
          ...toAwsSettings(input),
          Tags: input.tags && toAwsTags(input.tags),
        }),
      );
      if (input.dataType === IMAGE_DATA_TYPE) await assertImageStored(input.name, Version);
      return { name: storedName(input.name), version: Version, tier: Tier ?? null };
    },

    /** Makes a new version. What the input leaves out stays as it is. */
    async updateParameter(
      name: string,
      { value, loaded, ...settings }: UpdateParameterInput,
    ): Promise<UpdatedParameter> {
      const current = await describeParameter(name);
      const { version, lastModifiedDate } = toParameterSummary(current);
      assertLoadedState(`The parameter ${name}`, loaded, { version, lastModifiedDate });
      // AWS takes no new version without a value
      const keptValue = async () =>
        (await readValue(name, { version: current.Version, decrypt: true })).value;
      const { Version = 0, Tier } = await getClient().send(
        new PutParameterCommand({
          Name: name,
          Value: value ?? (await keptValue()),
          Overwrite: true,
          ...toAwsSettings(settings),
        }),
      );
      const dataType = settings.dataType ?? current.DataType;
      if (dataType === IMAGE_DATA_TYPE) await assertImageStored(name, Version);
      return {
        name,
        version: Version,
        tier: Tier ?? null,
        // AWS has no conditional save, so a change in the last moment can only be reported
        replacedVersion: Version > version + 1 ? Version - 1 : null,
      };
    },

    async deleteParameters(names: readonly string[]): Promise<DeletedParameters> {
      const result: DeletedParameters = { deletedNames: [], missingNames: [], failure: null };
      for (const [index, Names] of chunk(names, MAX_NAMES_PER_DELETE).entries()) {
        try {
          const { DeletedParameters = [], InvalidParameters = [] } = await getClient().send(
            new DeleteParametersCommand({ Names }),
          );
          result.deletedNames.push(...DeletedParameters);
          result.missingNames.push(...InvalidParameters);
        } catch (error) {
          if (index === 0) throw error;
          return {
            ...result,
            failure: {
              names: names.slice(index * MAX_NAMES_PER_DELETE),
              message: error instanceof Error ? error.message : String(error),
            },
          };
        }
      }
      return result;
    },

    /** A label that another version has moves to this one. */
    async setLabels(
      name: string,
      version: number,
      { labels, loaded }: LabelsChange,
    ): Promise<void> {
      const removed = loaded.filter((label) => !labels.includes(label));
      const added = labels.filter((label) => !loaded.includes(label));
      await withRollback(async (onFailure) => {
        // Removing first keeps a version with ten labels from going over the limit halfway
        if (removed.length > 0) {
          const { RemovedLabels = [] } = await namingParameter(name, () =>
            getClient().send(
              new UnlabelParameterVersionCommand({
                Name: name,
                ParameterVersion: version,
                Labels: removed,
              }),
            ),
          );
          if (RemovedLabels.length > 0) {
            onFailure(() => attachLabels(name, version, RemovedLabels));
          }
        }
        if (added.length > 0) await attachLabels(name, version, added);
      });
    },

    getTags: readTags,

    async setTags(name: string, change: TagsChange): Promise<void> {
      const resource = { ResourceType: TAG_RESOURCE_TYPE, ResourceId: name } as const;
      await saveTags(await readTags(name), change, {
        remove: (TagKeys) =>
          getClient().send(new RemoveTagsFromResourceCommand({ ...resource, TagKeys })),
        set: (tags) =>
          getClient().send(new AddTagsToResourceCommand({ ...resource, Tags: toAwsTags(tags) })),
      });
    },
  };
}

export type SsmService = ReturnType<typeof createSsmService>;
