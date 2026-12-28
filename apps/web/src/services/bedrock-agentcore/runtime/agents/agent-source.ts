import { isS3Uri } from '../../../../components/s3-location';
import type { FieldTexts } from '../../../../utils/edited-form';
import { formatCodeRuntime } from '../runtime-format';
import type { AgentRuntime, AgentSourceInput, CodeArtifact } from '../runtime-types';

// AgentCore's rule for the ECR image URI, and S3's for an object
const CONTAINER_URI_PATTERN =
  /^(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)\/((?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/)*[a-z0-9]+(?:[._-][a-z0-9]+)*)(?::([^:@]{1,300}))?(?:@(.+))?$/;
const OBJECT_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/(.*[^/])$/;
const REPOSITORY_PATTERN = /^\d{12}\.dkr\.ecr\.[a-z0-9-]+\.amazonaws\.com\/([^:@]+)/;
const ZIP_FILE_PATTERN = /\.zip$/i;
const MAX_FILE_BYTES = 250 * 1024 * 1024;
const MAX_ENTRY_POINT_PARTS = 2;
const DEFAULT_CODE_RUNTIME = 'PYTHON_3_14';

export type AgentSourceType = AgentSourceInput['type'];

/** Whether the .zip file is in Amazon S3 already, or goes there with the save. */
export type CodeOrigin = 'UPLOAD' | 'BUCKET';

/** Both sources, so a user who tries the other one finds the typed values again. */
export interface AgentSourceValues {
  type: AgentSourceType;
  containerUri: string;
  codeOrigin: CodeOrigin;
  /** The S3 URI of the bucket or folder that the file goes to. */
  uploadFolder: string;
  uploadFile: File | null;
  codeUri: string;
  codeVersionId: string;
  codeRuntime: string;
  /** Separated by spaces, for example "main.py". */
  entryPoint: string;
  /** The parts of the stored entry point, as one can have a space. */
  storedEntryPoint: string[];
}

export interface AgentSourceErrors {
  containerUri: string | null;
  uploadFolder: string | null;
  uploadFile: string | null;
  codeUri: string | null;
  entryPoint: string | null;
}

export const NO_SOURCE_ERRORS: AgentSourceErrors = {
  containerUri: null,
  uploadFolder: null,
  uploadFile: null,
  codeUri: null,
  entryPoint: null,
};

export function codeUri({ bucket, key }: Pick<CodeArtifact, 'bucket' | 'key'>): string {
  return `s3://${bucket}/${key}`;
}

export function agentSourceValues(
  runtime: Pick<AgentRuntime, 'containerUri' | 'code'> | null,
): AgentSourceValues {
  const code = runtime?.code;
  return {
    type: runtime && !code ? 'CONTAINER' : 'CODE',
    containerUri: runtime?.containerUri ?? '',
    codeOrigin: 'BUCKET',
    uploadFolder: '',
    uploadFile: null,
    codeUri: code ? codeUri(code) : '',
    codeVersionId: code?.versionId ?? '',
    codeRuntime: code?.runtime ?? DEFAULT_CODE_RUNTIME,
    entryPoint: (code?.entryPoint ?? []).join(' '),
    storedEntryPoint: code?.entryPoint ?? [],
  };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeAgentSource(values: AgentSourceValues): FieldTexts {
  const isCode = values.type === 'CODE';
  return {
    'Source type': isCode ? 'S3 Source' : 'ECR Container',
    'Image URI': isCode ? '' : values.containerUri,
    'S3 URI': isCode ? values.codeUri : '',
    'Object version': isCode ? values.codeVersionId : '',
    'Language runtime version': isCode ? formatCodeRuntime(values.codeRuntime) : '',
    'Agent entry point': isCode ? values.entryPoint : '',
  };
}

/** The repository of the account that an image URI names, or null for another one. */
export function parseRepositoryName(containerUri: string): string | null {
  return REPOSITORY_PATTERN.exec(containerUri.trim())?.[1] ?? null;
}

/** The bucket and the folder, whose key is empty or ends with a slash. Null for no S3 URI. */
export function parseFolderUri(uri: string): { bucket: string; key: string } | null {
  if (!isS3Uri(uri.trim())) return null;
  const [bucket = '', ...segments] = uri.trim().replace('s3://', '').split('/');
  const key = segments.join('/').replace(/\/+$/, '');
  return { bucket, key: key ? `${key}/` : '' };
}

/** The object that the S3 URI names, or null while it names none. */
export function parseObjectUri(uri: string): { bucket: string; key: string } | null {
  const [, bucket, key] = OBJECT_URI_PATTERN.exec(uri.trim()) ?? [];
  return bucket && key ? { bucket, key } : null;
}

function entryPointParts(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

export function toAgentSource(values: AgentSourceValues): AgentSourceInput {
  if (values.type === 'CONTAINER') {
    return { type: 'CONTAINER', containerUri: values.containerUri.trim() };
  }
  const { bucket, key } = parseObjectUri(values.codeUri) ?? { bucket: '', key: '' };
  const versionId = values.codeVersionId.trim();
  const { storedEntryPoint } = values;
  return {
    type: 'CODE',
    bucket,
    key,
    ...(versionId ? { versionId } : {}),
    runtime: values.codeRuntime,
    entryPoint:
      values.entryPoint === storedEntryPoint.join(' ')
        ? storedEntryPoint
        : entryPointParts(values.entryPoint),
  };
}

function containerUriError(uri: string): string | null {
  if (!uri) return 'Enter an image URI.';
  if (!CONTAINER_URI_PATTERN.test(uri)) {
    return 'Enter an Amazon ECR image URI such as <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>.';
  }
  return null;
}

function entryPointError(entryPoint: readonly string[]): string | null {
  if (entryPoint.length === 0) return 'Enter an entry point.';
  return entryPoint.length > MAX_ENTRY_POINT_PARTS
    ? 'Enter up to two parts, separated by a space.'
    : null;
}

function uploadFileError(file: File | null): string | null {
  if (!file || !ZIP_FILE_PATTERN.test(file.name)) return 'Choose a .zip file.';
  return file.size > MAX_FILE_BYTES ? 'Choose a file of up to 250 MB.' : null;
}

export function validateAgentSource(values: AgentSourceValues): AgentSourceErrors {
  const source = toAgentSource(values);
  if (source.type === 'CONTAINER') {
    return { ...NO_SOURCE_ERRORS, containerUri: containerUriError(source.containerUri) };
  }
  const isUpload = values.codeOrigin === 'UPLOAD';
  return {
    containerUri: null,
    uploadFolder:
      isUpload && !parseFolderUri(values.uploadFolder)
        ? 'Enter the S3 URI of a bucket or folder, such as s3://bucket/agents/.'
        : null,
    uploadFile: isUpload ? uploadFileError(values.uploadFile) : null,
    codeUri:
      isUpload || source.key
        ? null
        : 'Enter the S3 URI of a .zip file, such as s3://bucket/agent.zip.',
    entryPoint: entryPointError(source.entryPoint),
  };
}

export interface CodeUpload {
  bucket: string;
  key: string;
  file: File;
}

/** The file that the save has to upload first, or null. It gets a folder of its own. */
export function toCodeUpload(
  { type, codeOrigin, uploadFolder, uploadFile }: AgentSourceValues,
  agentName: string,
): CodeUpload | null {
  const destination = parseFolderUri(uploadFolder);
  if (type !== 'CODE' || codeOrigin !== 'UPLOAD' || !uploadFile || !destination) return null;
  // An older version of the agent can run from a file with the same name
  const folder = crypto.randomUUID();
  return {
    bucket: destination.bucket,
    key: `${destination.key}${agentName}/${folder}/${uploadFile.name}`,
    file: uploadFile,
  };
}

/** The source once the file is uploaded: from then on it is a file in a bucket. */
export function uploadedSource(values: AgentSourceValues, upload: CodeUpload): AgentSourceValues {
  return {
    ...values,
    codeOrigin: 'BUCKET',
    uploadFile: null,
    codeUri: codeUri(upload),
    codeVersionId: '',
  };
}
