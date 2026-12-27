import {
  CreateDataAutomationLibraryCommand,
  type DataAutomationLibrary,
  type DataAutomationLibraryIngestionJob,
  type DataAutomationLibraryIngestionJobSummary,
  type DataAutomationLibrarySummary,
  DeleteDataAutomationLibraryCommand,
  GetDataAutomationLibraryCommand,
  GetDataAutomationLibraryEntityCommand,
  GetDataAutomationLibraryIngestionJobCommand,
  type InlinePayload,
  InvokeDataAutomationLibraryIngestionJobCommand,
  type Language,
  type LibraryIngestionJobOperationType,
  ListDataAutomationLibrariesCommand,
  ListDataAutomationLibraryEntitiesCommand,
  ListDataAutomationLibraryIngestionJobsCommand,
  UpdateDataAutomationLibraryCommand,
  type VocabularyEntity,
  type VocabularyEntitySummary,
} from '@aws-sdk/client-bedrock-data-automation';
import { HeadBucketCommand, S3ServiceException } from '@aws-sdk/client-s3';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';
import { type TagMap, toBedrockTags } from '../shared/bedrock-tags.js';
import {
  arnResourceId,
  isNotFoundError,
  settledExceptNotFound,
  toIsoString,
} from './build-assess-format.js';

/** The only entity type of libraries: a custom vocabulary list. */
const VOCABULARY = 'VOCABULARY';
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export const VOCABULARY_LANGUAGES = [
  'EN',
  'ES',
  'FR',
  'DE',
  'IT',
  'PT',
  'JA',
  'KO',
  'CN',
  'TW',
  'HK',
] as const satisfies readonly Language[];
export type VocabularyLanguage = (typeof VOCABULARY_LANGUAGES)[number];

export interface LibrarySummaryDto {
  arn: string;
  id: string;
  name: string;
  description: string | null;
  /** ACTIVE, or DELETING for the seconds that a delete takes. */
  status: string | null;
  createdAt: string | null;
}

export interface VocabularySummaryDto {
  id: string;
  description: string | null;
  language: string | null;
  phraseCount: number;
  lastModifiedAt: string | null;
}

export interface PhraseDto {
  text: string;
  /** What the transcript shows instead of the text. */
  displayAsText: string | null;
}

/** An ingestion job replaces a vocabulary list as a whole. */
export interface VocabularyContentDto {
  description: string | null;
  language: string | null;
  phrases: PhraseDto[];
}

export interface VocabularyDto extends VocabularyContentDto {
  id: string;
  lastModifiedAt: string | null;
}

export interface IngestionJobDto {
  arn: string;
  id: string;
  operation: string | null;
  status: string | null;
  createdAt: string | null;
  completedAt: string | null;
  outputUri: string | null;
  errorMessage: string | null;
}

export interface LibraryDto extends LibrarySummaryDto {
  kmsKeyId: string | null;
  vocabularies: VocabularySummaryDto[];
  /** Newest first. */
  ingestionJobs: IngestionJobDto[];
}

export interface CreateLibraryInput {
  name: string;
  description?: string;
  kmsKeyArn?: string;
  tags?: TagMap;
}

export interface SaveVocabularyInput {
  description?: string;
  language: VocabularyLanguage;
  phrases: { text: string; displayAsText?: string }[];
  /** Where Bedrock writes the result of the ingestion job. */
  outputUri: string;
}

export interface CreateVocabularyInput extends SaveVocabularyInput {
  id: string;
}

export interface UpdateVocabularyInput extends SaveVocabularyInput {
  /** The list as the form was opened with it; a save from an older one is refused. */
  loaded?: VocabularyContentDto;
}

function toSummaryDto(library: DataAutomationLibrary): LibrarySummaryDto {
  const arn = library.libraryArn ?? '';
  return {
    arn,
    id: arnResourceId(arn),
    name: library.libraryName ?? arnResourceId(arn),
    description: library.libraryDescription || null,
    status: library.status ?? null,
    createdAt: toIsoString(library.creationTime),
  };
}

function toVocabularySummaryDto(entity: VocabularyEntitySummary): VocabularySummaryDto {
  return {
    id: entity.entityId ?? '',
    description: entity.description || null,
    language: entity.language ?? null,
    phraseCount: entity.numOfPhrases ?? 0,
    lastModifiedAt: toIsoString(entity.lastModifiedTime),
  };
}

function toContentDto(entity: VocabularyEntity): VocabularyContentDto {
  return {
    description: entity.description || null,
    language: entity.language ?? null,
    phrases: (entity.phrases ?? []).map(({ text = '', displayAsText }) => ({
      text,
      displayAsText: displayAsText ?? null,
    })),
  };
}

function toIngestionJobDto(job: DataAutomationLibraryIngestionJob): IngestionJobDto {
  const arn = job.jobArn ?? '';
  return {
    arn,
    id: arnResourceId(arn),
    operation: job.operationType ?? null,
    status: job.jobStatus ?? null,
    createdAt: toIsoString(job.creationTime),
    completedAt: toIsoString(job.completionTime),
    outputUri: job.outputConfiguration?.s3Uri ?? null,
    errorMessage: job.errorMessage ?? null,
  };
}

function conflictError(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ConflictException',
    $metadata: { httpStatusCode: HTTP_CONFLICT },
  });
}

async function readLibrary(
  context: BedrockContext,
  libraryArn: string,
): Promise<DataAutomationLibrary> {
  const response = await context
    .dataAutomation()
    .send(new GetDataAutomationLibraryCommand({ libraryArn }));
  if (!response.library)
    throw new Error(`GetDataAutomationLibrary answered no library for ${libraryArn}`);
  return response.library;
}

async function listVocabularies(
  context: BedrockContext,
  libraryArn: string,
): Promise<VocabularySummaryDto[]> {
  const vocabularies: VocabularySummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.dataAutomation().send(
      new ListDataAutomationLibraryEntitiesCommand({
        libraryArn,
        entityType: VOCABULARY,
        nextToken,
      }),
    );
    for (const { vocabulary } of response.entities ?? []) {
      if (vocabulary) vocabularies.push(toVocabularySummaryDto(vocabulary));
    }
    nextToken = response.nextToken;
  } while (nextToken);
  return vocabularies;
}

async function listJobSummaries(
  context: BedrockContext,
  libraryArn: string,
): Promise<DataAutomationLibraryIngestionJobSummary[]> {
  const jobs: DataAutomationLibraryIngestionJobSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .dataAutomation()
      .send(new ListDataAutomationLibraryIngestionJobsCommand({ libraryArn, nextToken }));
    jobs.push(...(response.jobs ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return jobs.sort((a, b) => (b.creationTime?.getTime() ?? 0) - (a.creationTime?.getTime() ?? 0));
}

async function readIngestionJob(
  context: BedrockContext,
  libraryArn: string,
  jobArn: string,
): Promise<IngestionJobDto> {
  const { job } = await context
    .dataAutomation()
    .send(new GetDataAutomationLibraryIngestionJobCommand({ libraryArn, jobArn }));
  if (!job) throw new Error(`GetDataAutomationLibraryIngestionJob answered no job for ${jobArn}`);
  return toIngestionJobDto(job);
}

/** The list holds no description or status, so each library is read too. */
export async function listLibraries(context: BedrockContext): Promise<LibrarySummaryDto[]> {
  const summaries: DataAutomationLibrarySummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .dataAutomation()
      .send(new ListDataAutomationLibrariesCommand({ nextToken }));
    summaries.push(...(response.libraries ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  const libraries = await settledExceptNotFound(
    summaries.map((summary) => readLibrary(context, summary.libraryArn ?? '')),
  );
  return libraries.map(toSummaryDto);
}

export async function getLibrary(context: BedrockContext, arn: string): Promise<LibraryDto> {
  const [library, jobs] = await Promise.all([
    readLibrary(context, arn),
    listJobSummaries(context, arn),
  ]);
  const ingestionJobs = await settledExceptNotFound(
    jobs.map((job) => readIngestionJob(context, arn, job.jobArn ?? '')),
  );
  return {
    ...toSummaryDto(library),
    kmsKeyId: library.kmsKeyId ?? null,
    // Read after the jobs, so that the lists of a job that has ended are in the same answer
    vocabularies: await listVocabularies(context, arn),
    ingestionJobs,
  };
}

export async function createLibrary(
  context: BedrockContext,
  { name, description, kmsKeyArn, tags }: CreateLibraryInput,
): Promise<LibraryDto> {
  const { libraryArn = '' } = await context.dataAutomation().send(
    new CreateDataAutomationLibraryCommand({
      libraryName: name,
      libraryDescription: description || undefined,
      encryptionConfiguration: kmsKeyArn ? { kmsKeyId: kmsKeyArn } : undefined,
      tags: tags && toBedrockTags(tags),
    }),
  );
  return getLibrary(context, libraryArn);
}

/** An empty description removes it. It is the only setting of a library that can change. */
export async function updateLibraryDescription(
  context: BedrockContext,
  arn: string,
  description: string,
): Promise<LibraryDto> {
  await context.dataAutomation().send(
    new UpdateDataAutomationLibraryCommand({
      libraryArn: arn,
      libraryDescription: description || undefined,
    }),
  );
  return getLibrary(context, arn);
}

/**
 * Bedrock runs one ingestion job of a library at a time and keeps a library while a job runs. The
 * emulator allows both, and a check against the stored list would not see what the job changes.
 */
async function assertNoRunningJob(context: BedrockContext, arn: string): Promise<void> {
  const jobs = await listJobSummaries(context, arn);
  if (jobs.some((job) => job.jobStatus === 'IN_PROGRESS')) {
    throw conflictError(
      'An ingestion job of this library is still running. Nothing was changed. Try again when the job has ended.',
    );
  }
}

export async function deleteLibrary(context: BedrockContext, arn: string): Promise<void> {
  await assertNoRunningJob(context, arn);
  await context.dataAutomation().send(new DeleteDataAutomationLibraryCommand({ libraryArn: arn }));
}

async function readVocabulary(
  context: BedrockContext,
  libraryArn: string,
  entityId: string,
): Promise<VocabularyEntity> {
  const { entity } = await context
    .dataAutomation()
    .send(
      new GetDataAutomationLibraryEntityCommand({ libraryArn, entityType: VOCABULARY, entityId }),
    );
  if (!entity?.vocabulary)
    throw new Error(`GetDataAutomationLibraryEntity answered no vocabulary for ${entityId}`);
  return entity.vocabulary;
}

export async function getVocabulary(
  context: BedrockContext,
  libraryArn: string,
  id: string,
): Promise<VocabularyDto> {
  const entity = await readVocabulary(context, libraryArn, id);
  return { id, ...toContentDto(entity), lastModifiedAt: toIsoString(entity.lastModifiedTime) };
}

/** Bedrock says no more than that a parameter is invalid when the bucket does not exist. */
async function assertOutputBucket(context: BedrockContext, outputUri: string): Promise<void> {
  const bucket = new URL(outputUri).host;
  try {
    await context.s3().send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (error) {
    const isMissing =
      error instanceof S3ServiceException && error.$metadata.httpStatusCode === HTTP_NOT_FOUND;
    if (!isMissing) throw error;
    throw Object.assign(new Error(`The bucket ${bucket} does not exist.`), {
      name: 'NoSuchOutputBucket',
      $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
    });
  }
}

async function startIngestionJob(
  context: BedrockContext,
  libraryArn: string,
  operationType: LibraryIngestionJobOperationType,
  inlinePayload: InlinePayload,
  outputUri: string,
): Promise<IngestionJobDto> {
  await assertOutputBucket(context, outputUri);
  const { jobArn = '' } = await context.dataAutomation().send(
    new InvokeDataAutomationLibraryIngestionJobCommand({
      libraryArn,
      entityType: VOCABULARY,
      operationType,
      inputConfiguration: { inlinePayload },
      outputConfiguration: { s3Uri: outputUri },
    }),
  );
  return readIngestionJob(context, libraryArn, jobArn);
}

function upsertVocabulary(
  context: BedrockContext,
  libraryArn: string,
  entityId: string,
  { description, language, phrases, outputUri }: SaveVocabularyInput,
): Promise<IngestionJobDto> {
  const vocabulary = {
    entityId,
    description: description || undefined,
    language,
    phrases: phrases.map(({ text, displayAsText }) => ({
      text,
      displayAsText: displayAsText || undefined,
    })),
  };
  return startIngestionJob(
    context,
    libraryArn,
    'UPSERT',
    { upsertEntitiesInfo: [{ vocabulary }] },
    outputUri,
  );
}

async function hasVocabulary(
  context: BedrockContext,
  libraryArn: string,
  id: string,
): Promise<boolean> {
  try {
    await readVocabulary(context, libraryArn, id);
    return true;
  } catch (error) {
    if (isNotFoundError(error)) return false;
    throw error;
  }
}

/** Refused when the library has a list with this ID, which the job would replace. */
export async function createVocabulary(
  context: BedrockContext,
  libraryArn: string,
  { id, ...input }: CreateVocabularyInput,
): Promise<IngestionJobDto> {
  await assertNoRunningJob(context, libraryArn);
  if (await hasVocabulary(context, libraryArn, id)) {
    throw conflictError(
      `This library already has a custom vocabulary list with the ID ${id}. Choose another ID, or edit that list.`,
    );
  }
  return upsertVocabulary(context, libraryArn, id, input);
}

export async function updateVocabulary(
  context: BedrockContext,
  libraryArn: string,
  id: string,
  { loaded, ...input }: UpdateVocabularyInput,
): Promise<IngestionJobDto> {
  await assertNoRunningJob(context, libraryArn);
  const current = await readVocabulary(context, libraryArn, id);
  assertLoadedState(`The custom vocabulary list ${id}`, loaded, toContentDto(current));
  return upsertVocabulary(context, libraryArn, id, input);
}

export async function deleteVocabulary(
  context: BedrockContext,
  libraryArn: string,
  id: string,
  outputUri: string,
): Promise<IngestionJobDto> {
  await assertNoRunningJob(context, libraryArn);
  // A job for a list that does not exist would say that it completed
  await readVocabulary(context, libraryArn, id);
  return startIngestionJob(
    context,
    libraryArn,
    'DELETE',
    { deleteEntitiesInfo: { entityIds: [id] } },
    outputUri,
  );
}
