import {
  type CacheBehavior,
  type CloudFrontClient,
  CreateFunctionCommand,
  type DefaultCacheBehavior,
  DeleteFunctionCommand,
  DescribeFunctionCommand,
  type DistributionSummary,
  type FunctionConfig,
  type FunctionRuntime,
  type FunctionStage,
  type FunctionSummary,
  GetFunctionCommand,
  ListFunctionsCommand,
  ListKeyValueStoresCommand,
  PublishFunctionCommand,
  TestFunctionCommand,
  UpdateFunctionCommand,
} from '@aws-sdk/client-cloudfront';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { TagMap, TagsChange } from '../../shared/save-tags.js';
import { conflictError, isMissing, isStaleETag, missingPartError } from '../cloudfront-errors.js';
import {
  type EdgeFunction,
  FUNCTION_EVENTS,
  type FunctionField,
  setEdgeFunction,
  toEdgeFunctions,
} from '../behaviors/edge-functions.js';
import {
  listDistributionSummaries,
  saveDistribution,
} from '../distributions/distribution-store.js';
import { changeTags, readTags, toTagItems } from '../distributions/distribution-tags.js';
import { mergeChanges, toItemList } from '../merge-changes.js';
import { readAllItems } from '../read-all-items.js';
import { deleteWithETag, saveWithETag } from '../save-with-etag.js';

export interface FunctionRow {
  name: string;
  arn: string;
  description: string;
  runtime: string;
  /** As CloudFront names it: UNPUBLISHED, UNASSOCIATED, DEPLOYED or IN_PROGRESS. */
  status: string;
  /** ISO 8601. */
  lastModifiedAt: string | null;
}

export interface KeyValueStore {
  arn: string;
  /** Null when the store can't be found. */
  name: string | null;
}

export interface StageDetail {
  runtime: string;
  code: string;
  /** Without it, `code` has replacement characters where the stored code has other bytes. */
  isUtf8: boolean;
  lastModifiedAt: string | null;
  keyValueStores: KeyValueStore[];
}

export type ViewerEventField = Extract<
  FunctionField,
  'viewerRequestFunction' | 'viewerResponseFunction'
>;

/** One event of one behavior that runs the function. */
export interface AssociationPlace {
  distributionId: string;
  /** Null for the default behavior. */
  pathPattern: string | null;
  event: ViewerEventField;
}

export interface Association extends AssociationPlace {
  description: string | null;
}

export interface FunctionDetail extends Pick<
  FunctionRow,
  'name' | 'arn' | 'description' | 'status'
> {
  development: StageDetail & { eTag: string };
  /** Null before the first publish. */
  live: StageDetail | null;
  tags: TagMap;
  associations: Association[];
}

export interface NewFunction {
  name: string;
  description: string;
  runtime: FunctionRuntime;
  tags: TagMap;
}

export type FunctionDetails = Pick<NewFunction, 'description' | 'runtime'>;

export interface FunctionTest {
  stage: FunctionStage;
  /** JSON. */
  event: string;
}

export interface FunctionTestResult {
  /** JSON, or empty after an error. */
  output: string;
  errorMessage: string | null;
  logs: string[];
  /** 0 to 100. Null when CloudFront doesn't say. */
  computeUtilization: number | null;
}

interface StoredFunction {
  config: FunctionConfig;
  /** As CloudFront answered it. It goes back like that unless the user changes the code. */
  code: Uint8Array;
}

const DEVELOPMENT = 'DEVELOPMENT';
const LIVE = 'LIVE';
const VIEWER_FIELDS: readonly ViewerEventField[] = [
  'viewerRequestFunction',
  'viewerResponseFunction',
];

/** Works for a viewer request, and changes nothing until the user edits it. */
const NEW_CODE = `function handler(event) {
  // Change the request here, or return a response to answer without the origin
  var request = event.request;
  return request;
}
`;

/** Both keep a byte order mark, so that a save of the text doesn't drop it. */
const LENIENT_DECODER = new TextDecoder('utf-8', { ignoreBOM: true });
const STRICT_DECODER = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });

function toText(code: Uint8Array): string {
  return LENIENT_DECODER.decode(code);
}

function isUtf8(code: Uint8Array): boolean {
  try {
    STRICT_DECODER.decode(code);
    return true;
  } catch {
    return false;
  }
}

function storeArnsOf(config: FunctionConfig | undefined): string[] {
  return (config?.KeyValueStoreAssociations?.Items ?? []).map(
    ({ KeyValueStoreARN }) => KeyValueStoreARN ?? '',
  );
}

function toRow({ Name, Status, FunctionConfig, FunctionMetadata }: FunctionSummary): FunctionRow {
  return {
    name: Name ?? '',
    arn: FunctionMetadata?.FunctionARN ?? '',
    description: FunctionConfig?.Comment ?? '',
    runtime: FunctionConfig?.Runtime ?? '',
    status: Status ?? '',
    lastModifiedAt: FunctionMetadata?.LastModifiedTime?.toISOString() ?? null,
  };
}

function behaviorName(pathPattern: string | null): string {
  return pathPattern === null ? 'The default behavior' : `The behavior ${pathPattern}`;
}

function associationsOf(distribution: DistributionSummary, arn: string): Association[] {
  const { Id = '', Comment, CacheBehaviors, DefaultCacheBehavior } = distribution;
  const behaviors: {
    pathPattern: string | null;
    behavior: CacheBehavior | DefaultCacheBehavior;
  }[] = [
    ...(CacheBehaviors?.Items ?? []).map((behavior) => ({
      pathPattern: behavior.PathPattern ?? '',
      behavior,
    })),
    ...(DefaultCacheBehavior ? [{ pathPattern: null, behavior: DefaultCacheBehavior }] : []),
  ];
  return behaviors.flatMap(({ pathPattern, behavior }) => {
    const functions = toEdgeFunctions(behavior);
    return VIEWER_FIELDS.filter((event) => functions[event]?.arn === arn).map((event) => ({
      distributionId: Id,
      description: Comment || null,
      pathPattern,
      event,
    }));
  });
}

/** On AWS, a behavior can't have both kinds of functions for its viewer events. */
function assertFreeEvent(
  functions: Record<FunctionField, EdgeFunction | null>,
  { pathPattern, event }: AssociationPlace,
): void {
  if (functions[event]) {
    const eventName = FUNCTION_EVENTS[event].replace('-', ' ');
    throw conflictError(
      `${behaviorName(pathPattern)} already runs a function for each ${eventName}.`,
    );
  }
  if (VIEWER_FIELDS.some((field) => functions[field]?.kind === 'lambda')) {
    throw conflictError(
      `${behaviorName(pathPattern)} runs a Lambda@Edge function for a viewer event, which excludes CloudFront functions.`,
    );
  }
}

export function createFunctionsService(getClient: () => CloudFrontClient) {
  async function describe(name: string, stage: FunctionStage) {
    const { FunctionSummary, ETag } = await getClient().send(
      new DescribeFunctionCommand({ Name: name, Stage: stage }),
    );
    if (!FunctionSummary) throw new Error('CloudFront answered without the function.');
    return { summary: FunctionSummary, eTag: ETag };
  }

  async function readCode(name: string, stage: FunctionStage) {
    const { FunctionCode, ETag } = await getClient().send(
      new GetFunctionCommand({ Name: name, Stage: stage }),
    );
    return { code: FunctionCode ?? new Uint8Array(), eTag: ETag };
  }

  async function readStage(name: string, stage: FunctionStage) {
    // The ETag comes with the code, so nobody can publish other code than the one that they saw
    const [{ summary }, { code, eTag }] = await Promise.all([
      describe(name, stage),
      readCode(name, stage),
    ]);
    return { summary, code, eTag: eTag ?? '' };
  }

  async function readLiveStage(name: string) {
    try {
      return await readStage(name, LIVE);
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async function arnOf(name: string): Promise<string> {
    const { summary } = await describe(name, DEVELOPMENT);
    return summary.FunctionMetadata?.FunctionARN ?? '';
  }

  /**
   * The names of the stores by their ARNs. Playground only names them, so a list that can't be read
   * doesn't stop the page.
   */
  async function readStoreNames(): Promise<Map<string, string>> {
    try {
      const stores = await readAllItems(
        async (Marker) =>
          (await getClient().send(new ListKeyValueStoresCommand({ Marker }))).KeyValueStoreList,
      );
      return new Map(stores.map(({ ARN = '', Name = '' }) => [ARN, Name]));
    } catch {
      return new Map();
    }
  }

  async function listFunctions(): Promise<FunctionRow[]> {
    // Every function has this stage, and some have the live one too
    const functions = await readAllItems(
      async (Marker) =>
        (await getClient().send(new ListFunctionsCommand({ Stage: DEVELOPMENT, Marker })))
          .FunctionList,
    );
    return functions.map(toRow);
  }

  async function getFunction(name: string): Promise<FunctionDetail> {
    const development = await readStage(name, DEVELOPMENT);
    const arn = development.summary.FunctionMetadata?.FunctionARN ?? '';
    const [live, tags, distributions] = await Promise.all([
      readLiveStage(name),
      readTags(getClient(), arn),
      listDistributionSummaries(getClient()),
    ]);
    const hasStores = [development, live].some(
      (stage) => storeArnsOf(stage?.summary.FunctionConfig).length > 0,
    );
    const storeNames = hasStores ? await readStoreNames() : new Map<string, string>();
    const toDetail = ({ summary, code }: { summary: FunctionSummary; code: Uint8Array }) => {
      const { runtime, lastModifiedAt } = toRow(summary);
      return {
        runtime,
        code: toText(code),
        isUtf8: isUtf8(code),
        lastModifiedAt,
        keyValueStores: storeArnsOf(summary.FunctionConfig).map((storeArn) => ({
          arn: storeArn,
          name: storeNames.get(storeArn) ?? null,
        })),
      };
    };
    const { description, status } = toRow(development.summary);
    return {
      name,
      arn,
      description,
      status,
      development: { ...toDetail(development), eTag: development.eTag },
      live: live && toDetail(live),
      tags,
      associations: distributions.flatMap((distribution) => associationsOf(distribution, arn)),
    };
  }

  async function createFunction({ name, description, runtime, tags }: NewFunction): Promise<void> {
    try {
      await getClient().send(
        new CreateFunctionCommand({
          Name: name,
          FunctionConfig: { Comment: description, Runtime: runtime },
          FunctionCode: new TextEncoder().encode(NEW_CODE),
          ...(Object.keys(tags).length > 0 && { Tags: toTagItems(tags) }),
        }),
      );
    } catch (error) {
      // The emulator answers without a message
      if ((error as { name?: string }).name !== 'FunctionAlreadyExists') throw error;
      throw conflictError(`A function with the name ${name} already exists.`);
    }
  }

  /** The configuration goes back as it was read, so a key value store of the function stays. */
  async function saveFunction(
    name: string,
    change: (stored: StoredFunction) => StoredFunction,
  ): Promise<void> {
    await saveWithETag<StoredFunction>(
      {
        subject: `Function ${name}`,
        read: async () => {
          // The ETag of the first read, so a save between the two makes this one start again
          const { code, eTag } = await readCode(name, DEVELOPMENT);
          const { summary } = await describe(name, DEVELOPMENT);
          const config = summary.FunctionConfig ?? { Comment: '', Runtime: undefined };
          return { state: { config, code }, eTag };
        },
        write: ({ config, code }, eTag) =>
          getClient().send(
            new UpdateFunctionCommand({
              Name: name,
              IfMatch: eTag,
              FunctionConfig: config,
              FunctionCode: code,
            }),
          ),
      },
      change,
    );
  }

  async function updateDetails(
    name: string,
    { loaded, ...edited }: FunctionDetails & { loaded?: FunctionDetails },
  ): Promise<void> {
    await saveFunction(name, ({ config, code }) => {
      const current = {
        description: config.Comment ?? '',
        runtime: config.Runtime as FunctionRuntime,
      };
      const merged = mergeChanges('The function', { current, edited, loaded });
      return { code, config: { ...config, Comment: merged.description, Runtime: merged.runtime } };
    });
  }

  async function updateCode(
    name: string,
    { code, loaded }: { code: string; loaded?: string },
  ): Promise<void> {
    await saveFunction(name, (stored) => {
      const current = { code: toText(stored.code) };
      const merged = mergeChanges('The code of the function', {
        current,
        edited: { code },
        ...(loaded !== undefined && { loaded: { code: loaded } }),
      });
      // The text can have replacement characters, so only new code is written from it
      return merged.code === current.code
        ? stored
        : { ...stored, code: new TextEncoder().encode(merged.code) };
    });
  }

  async function updateTags(name: string, change: TagsChange): Promise<void> {
    await changeTags(getClient(), await arnOf(name), change);
  }

  async function testFunction(
    name: string,
    { stage, event }: FunctionTest,
  ): Promise<FunctionTestResult> {
    const { eTag } = await describe(name, stage);
    const { TestResult } = await getClient().send(
      new TestFunctionCommand({
        Name: name,
        IfMatch: eTag,
        Stage: stage,
        EventObject: new TextEncoder().encode(event),
      }),
    );
    const { FunctionOutput, FunctionErrorMessage, FunctionExecutionLogs, ComputeUtilization } =
      TestResult ?? {};
    const errorMessage = FunctionErrorMessage || null;
    return {
      output: errorMessage ? '' : (FunctionOutput ?? ''),
      errorMessage,
      logs: FunctionExecutionLogs ?? [],
      computeUtilization: ComputeUtilization ? Number(ComputeUtilization) : null,
    };
  }

  /** Publishes only the code that the user saw, which is the one with this ETag. */
  async function publishFunction(name: string, eTag: string): Promise<void> {
    try {
      await getClient().send(new PublishFunctionCommand({ Name: name, IfMatch: eTag }));
    } catch (error) {
      if (isStaleETag(error)) throw changedSinceOpenedError(`Function ${name}`);
      throw error;
    }
  }

  async function deleteFunction(name: string): Promise<void> {
    await deleteWithETag(
      `Function ${name}`,
      async () => (await describe(name, DEVELOPMENT)).eTag,
      (eTag) => getClient().send(new DeleteFunctionCommand({ Name: name, IfMatch: eTag })),
    );
  }

  async function changeBehavior(
    { distributionId, pathPattern }: AssociationPlace,
    change: (behavior: CacheBehavior | DefaultCacheBehavior) => void,
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      if (pathPattern === null) {
        const behavior = { ...config.DefaultCacheBehavior } as DefaultCacheBehavior;
        change(behavior);
        return { ...config, DefaultCacheBehavior: behavior };
      }
      const behaviors = config.CacheBehaviors?.Items ?? [];
      const index = behaviors.findIndex(({ PathPattern }) => PathPattern === pathPattern);
      if (index < 0) throw missingPartError(`The behavior ${pathPattern} does not exist.`);
      const behavior = { ...behaviors[index] } as CacheBehavior;
      change(behavior);
      return { ...config, CacheBehaviors: toItemList(behaviors.with(index, behavior)) };
    });
  }

  async function addAssociation(name: string, place: AssociationPlace): Promise<void> {
    const arn = await arnOf(name);
    await changeBehavior(place, (behavior) => {
      assertFreeEvent(toEdgeFunctions(behavior), place);
      setEdgeFunction(behavior, place.event, {
        kind: 'cloudfront-function',
        arn,
        includesBody: false,
      });
    });
  }

  /** Leaves another function alone that took the place in the meantime. */
  async function removeAssociation(name: string, place: AssociationPlace): Promise<void> {
    const arn = await arnOf(name);
    await changeBehavior(place, (behavior) => {
      if (toEdgeFunctions(behavior)[place.event]?.arn !== arn) return;
      setEdgeFunction(behavior, place.event, null);
    });
  }

  return {
    listFunctions,
    getFunction,
    createFunction,
    updateDetails,
    updateCode,
    updateTags,
    testFunction,
    publishFunction,
    deleteFunction,
    addAssociation,
    removeAssociation,
  };
}
