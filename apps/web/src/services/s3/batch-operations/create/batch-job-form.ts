import { serviceRoleError, type ServiceRoleChoice } from '../../../../components/service-role';
import { toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import { priorityError } from '../batch-job-priority';
import type { CreateBatchJobRequest } from '../batch-jobs-queries';
import type { BatchManifestInput, BatchOperationInput, ReportScope } from '../batch-jobs-types';

const MAX_OBJECT_TAGS = 10;

export interface BatchJobForm {
  manifestSource: 'generated' | 'csv';
  sourceBucket: string;
  keyPrefix: string;
  keySuffix: string;
  keySubstring: string;
  savesObjectList: boolean;
  objectListBucket: string;
  manifestUri: string;
  hasVersionIds: boolean;
  operation: BatchOperationInput['type'];
  targetUri: string;
  storageClass: string;
  functionArn: string;
  objectTags: TagDraft[];
  description: string;
  priority: string;
  hasReport: boolean;
  reportScope: ReportScope;
  reportUri: string;
  role: ServiceRoleChoice;
  tags: TagDraft[];
}

export type BatchJobFormErrors = Partial<Record<keyof BatchJobForm, string>>;

export interface BatchJobStepProps {
  form: BatchJobForm;
  errors: BatchJobFormErrors;
  /** Tag rows show their errors only after the step was submitted. */
  showErrors: boolean;
  onChange: (changes: Partial<BatchJobForm>) => void;
}

export function createDefaultForm(defaultRoleName: string): BatchJobForm {
  return {
    manifestSource: 'generated',
    sourceBucket: '',
    keyPrefix: '',
    keySuffix: '',
    keySubstring: '',
    savesObjectList: false,
    objectListBucket: '',
    manifestUri: '',
    hasVersionIds: false,
    operation: 'copy',
    targetUri: '',
    storageClass: 'STANDARD',
    functionArn: '',
    objectTags: [],
    description: '',
    priority: '10',
    hasReport: true,
    reportScope: 'FailedTasksOnly',
    reportUri: '',
    role: { mode: 'new', roleName: defaultRoleName },
    tags: [],
  };
}

interface S3Location {
  bucket: string;
  /** Without a slash at either end. */
  key: string;
}

/** Splits "s3://bucket/a/b"; null when the text is not an S3 URI. */
export function parseS3Uri(uri: string): S3Location | null {
  const match = /^s3:\/\/([^/\s]+)(?:\/(.*))?$/.exec(uri.trim());
  if (!match?.[1]) return null;
  return { bucket: match[1], key: (match[2] ?? '').replace(/^\/+|\/+$/g, '') };
}

const URI_ERROR = 'Enter an S3 URI, for example s3://bucket/prefix.';

function uriError(uri: string): string | undefined {
  return parseS3Uri(uri) ? undefined : URI_ERROR;
}

function validateObjectList(form: BatchJobForm): BatchJobFormErrors {
  if (form.manifestSource === 'csv') {
    return parseS3Uri(form.manifestUri)?.key
      ? {}
      : { manifestUri: 'Enter the S3 URI of a CSV object, for example s3://bucket/manifest.csv.' };
  }
  return {
    ...(form.sourceBucket ? {} : { sourceBucket: 'Choose a bucket.' }),
    ...(form.savesObjectList && !form.objectListBucket
      ? { objectListBucket: 'Choose a bucket.' }
      : {}),
  };
}

function objectTagsError(tags: TagDraft[]): string | undefined {
  if (tags.length === 0) return 'Add at least one tag.';
  if (tags.length > MAX_OBJECT_TAGS) return `An object can have up to ${MAX_OBJECT_TAGS} tags.`;
  return validateTags(tags).find((error) => error !== null) ?? undefined;
}

function validateOperation(form: BatchJobForm): BatchJobFormErrors {
  switch (form.operation) {
    case 'copy':
      return { targetUri: uriError(form.targetUri) };
    case 'invokeLambda':
      return {
        functionArn: form.functionArn.startsWith('arn:')
          ? undefined
          : 'Choose a function or enter its ARN.',
      };
    case 'replaceTags':
      return { objectTags: objectTagsError(form.objectTags) };
    case 'deleteTags':
      return {};
  }
}

function validateOptions(form: BatchJobForm): BatchJobFormErrors {
  return {
    priority: priorityError(form.priority),
    reportUri: form.hasReport ? uriError(form.reportUri) : undefined,
    role: serviceRoleError(form.role) ?? undefined,
    tags: validateTags(form.tags).find((error) => error !== null) ?? undefined,
  };
}

/** One validator per wizard step before the review, in order. */
const STEP_VALIDATORS = [validateObjectList, validateOperation, validateOptions];

export function validateStep(form: BatchJobForm, stepIndex: number): BatchJobFormErrors {
  return STEP_VALIDATORS[stepIndex]?.(form) ?? {};
}

/** The first step before the given one that still has an error. */
export function findInvalidStep(form: BatchJobForm, endIndex: number): number | undefined {
  for (let stepIndex = 0; stepIndex < endIndex; stepIndex += 1) {
    if (Object.values(validateStep(form, stepIndex)).some(Boolean)) return stepIndex;
  }
  return undefined;
}

/** For optional request fields: left out when blank. */
function optional<Key extends string>(key: Key, value: string): Partial<Record<Key, string>> {
  const text = value.trim();
  return (text ? { [key]: text } : {}) as Partial<Record<Key, string>>;
}

function toManifestInput(form: BatchJobForm): BatchManifestInput {
  if (form.manifestSource === 'csv') {
    const { bucket = '', key = '' } = parseS3Uri(form.manifestUri) ?? {};
    return { source: 'csv', bucket, key, hasVersionIds: form.hasVersionIds };
  }
  return {
    source: 'generated',
    bucket: form.sourceBucket,
    ...optional('prefix', form.keyPrefix),
    ...optional('suffix', form.keySuffix),
    ...optional('substring', form.keySubstring),
    ...(form.savesObjectList ? { outputBucket: form.objectListBucket } : {}),
  };
}

function toOperationInput(form: BatchJobForm): BatchOperationInput {
  switch (form.operation) {
    case 'copy': {
      const { bucket = '', key = '' } = parseS3Uri(form.targetUri) ?? {};
      return { type: 'copy', bucket, ...optional('prefix', key), storageClass: form.storageClass };
    }
    case 'invokeLambda':
      return { type: 'invokeLambda', functionArn: form.functionArn };
    case 'replaceTags':
      return { type: 'replaceTags', tags: toTagMap(form.objectTags) };
    case 'deleteTags':
      return { type: 'deleteTags' };
  }
}

export function toCreateRequest(form: BatchJobForm): CreateBatchJobRequest {
  const { bucket = '', key = '' } = parseS3Uri(form.reportUri) ?? {};
  return {
    ...optional('description', form.description),
    priority: Number(form.priority),
    role: form.role,
    operation: toOperationInput(form),
    manifest: toManifestInput(form),
    ...(form.hasReport
      ? { report: { bucket, ...optional('prefix', key), scope: form.reportScope } }
      : {}),
    ...(form.tags.length > 0 ? { tags: toTagMap(form.tags) } : {}),
  };
}
