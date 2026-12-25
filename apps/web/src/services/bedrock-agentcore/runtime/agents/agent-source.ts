import { named, type Rebased, rebaseForm } from '../../components/rebase-form';
import { formatCodeRuntime } from '../runtime-format';
import type { AgentRuntime, AgentSourceInput, CodeArtifact } from '../runtime-types';

// AgentCore's rule for the ECR image URI, and S3's for an object
const CONTAINER_URI_PATTERN =
  /^(([0-9]{12})\.dkr\.ecr\.([a-z0-9-]+)\.amazonaws\.com(\.cn)?|public\.ecr\.aws)\/((?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/)*[a-z0-9]+(?:[._-][a-z0-9]+)*)(?::([^:@]{1,300}))?(?:@(.+))?$/;
const OBJECT_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/(.*[^/])$/;
const MAX_ENTRY_POINT_PARTS = 2;
const DEFAULT_CODE_RUNTIME = 'PYTHON_3_13';

export const CONTAINER_URI_CONSTRAINT =
  'Format: <account id>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>';

export type AgentSourceType = AgentSourceInput['type'];

/** Both sources, so a user who tries the other one finds the typed values again. */
export interface AgentSourceValues {
  type: AgentSourceType;
  containerUri: string;
  codeUri: string;
  codeVersionId: string;
  codeRuntime: string;
  /** Separated by spaces, for example "main.py". */
  entryPoint: string;
}

export interface AgentSourceErrors {
  containerUri: string | null;
  codeUri: string | null;
  entryPoint: string | null;
}

export const NO_SOURCE_ERRORS: AgentSourceErrors = {
  containerUri: null,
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
    type: code ? 'CODE' : 'CONTAINER',
    containerUri: runtime?.containerUri ?? '',
    codeUri: code ? codeUri(code) : '',
    codeVersionId: code?.versionId ?? '',
    codeRuntime: code?.runtime ?? DEFAULT_CODE_RUNTIME,
    entryPoint: (code?.entryPoint ?? []).join(' '),
  };
}

/** The user's changes on top of a source that was changed elsewhere while the form was open. */
export function rebaseAgentSource(
  opened: AgentSourceValues,
  edited: AgentSourceValues,
  stored: AgentSourceValues,
): Rebased<AgentSourceValues> {
  const isStoredCode = stored.type === 'CODE';
  return rebaseForm(
    opened,
    edited,
    stored,
    {
      type: () => `Source type ${isStoredCode ? 'Code in Amazon S3' : 'Container image'}`,
      containerUri: named('Container image URI'),
      codeUri: named('S3 URI'),
      codeVersionId: named('Object version'),
      ...(isStoredCode
        ? { codeRuntime: (runtime: string) => `Runtime ${formatCodeRuntime(runtime)}` }
        : {}),
      entryPoint: named('Entry point'),
    },
    [
      {
        kind: 'type',
        fields: ['containerUri', 'codeUri', 'codeVersionId', 'codeRuntime', 'entryPoint'],
      },
    ],
  );
}

function entryPointParts(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/** `storedEntryPoint` keeps its parts as they are, also one with a space, when it is untouched. */
export function toAgentSource(
  values: AgentSourceValues,
  storedEntryPoint: string[] = [],
): AgentSourceInput {
  if (values.type === 'CONTAINER') {
    return { type: 'CONTAINER', containerUri: values.containerUri.trim() };
  }
  const [, bucket = '', key = ''] = OBJECT_URI_PATTERN.exec(values.codeUri.trim()) ?? [];
  const versionId = values.codeVersionId.trim();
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
  if (!uri) return 'Enter a container image URI.';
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

export function validateAgentSource(
  values: AgentSourceValues,
  storedEntryPoint?: string[],
): AgentSourceErrors {
  const source = toAgentSource(values, storedEntryPoint);
  if (source.type === 'CONTAINER') {
    return { ...NO_SOURCE_ERRORS, containerUri: containerUriError(source.containerUri) };
  }
  return {
    containerUri: null,
    codeUri: source.key ? null : 'Enter the S3 URI of a .zip file, such as s3://bucket/agent.zip.',
    entryPoint: entryPointError(source.entryPoint),
  };
}
