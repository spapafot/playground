import { type TagDraft } from '../../../../utils/tags';
import { encodeBase64, encodeUtf8Base64 } from '../../base64';
import { validateBedrockTags } from '../../components/bedrock-tags';
import {
  DEFAULT_KMS_KEY,
  type KmsKeyDraft,
  validateKmsKeyDraft,
} from '../../components/kms-key-draft';
import type {
  PolicyDefinition,
  PolicyDefinitionInput,
  PolicyDocument,
  PolicyDocumentType,
} from '../safeguards-types';

export const MAX_POLICY_NAME_LENGTH = 256;
export const MAX_POLICY_DESCRIPTION_LENGTH = 1024;
export const MAX_SOURCE_DESCRIPTION_LENGTH = 4000;
export const MAX_SOURCE_TEXT_LENGTH = 100_000;
/** Bedrock's limit on a build document. */
export const MAX_DOCUMENT_BYTES = 5_000_000;
/** The name Playground gives a document typed in as text. */
export const TEXT_DOCUMENT_NAME = 'source-content.txt';

const POLICY_NAME_PATTERN = /^[0-9a-zA-Z-_ ]+$/;

export type PolicySourceType = 'document' | 'import';
export type DocumentInputType = 'file' | 'text';

/** The document fields the create form and "Start build" share. */
export interface DocumentSourceValues {
  inputType: DocumentInputType;
  file: File | null;
  text: string;
  description: string;
}

export interface DocumentSourceErrors {
  file?: string;
  text?: string;
  description?: string;
}

export interface CreatePolicyFormValues {
  name: string;
  description: string;
  sourceType: PolicySourceType;
  document: DocumentSourceValues;
  definitionFile: File | null;
  /** Of an import: a document whose rules are merged with the imported ones. */
  hasAdditionalDocument: boolean;
  tags: TagDraft[];
  kmsKey: KmsKeyDraft;
}

export interface CreatePolicyErrors {
  name?: string;
  description?: string;
  document: DocumentSourceErrors;
  definitionFile?: string;
  tags: Array<string | null>;
  kmsKey?: string;
}

export const NO_POLICY_ERRORS: CreatePolicyErrors = { document: {}, tags: [] };

export function emptyDocumentSource(): DocumentSourceValues {
  return { inputType: 'file', file: null, text: '', description: '' };
}

export function defaultCreatePolicyValues(): CreatePolicyFormValues {
  return {
    name: '',
    description: '',
    sourceType: 'document',
    document: emptyDocumentSource(),
    definitionFile: null,
    hasAdditionalDocument: false,
    tags: [],
    kmsKey: DEFAULT_KMS_KEY,
  };
}

export function validatePolicyName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a name.';
  if (trimmed.length > MAX_POLICY_NAME_LENGTH) return 'The name can have up to 256 characters.';
  if (!POLICY_NAME_PATTERN.test(trimmed)) {
    return 'Valid characters are a-z, A-Z, 0-9, _ (underscore), - (hyphen) and space.';
  }
  return undefined;
}

export function validatePolicyDescription(description: string): string | undefined {
  return description.length > MAX_POLICY_DESCRIPTION_LENGTH
    ? 'The description can have up to 1024 characters.'
    : undefined;
}

/** pdf or txt from the file's extension or MIME type; null for anything else. */
export function documentTypeOf(file: File): PolicyDocumentType | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (name.endsWith('.txt') || file.type === 'text/plain') return 'txt';
  return null;
}

export function validateDocumentSource(source: DocumentSourceValues): DocumentSourceErrors {
  let fileError: string | undefined;
  let textError: string | undefined;
  if (source.inputType === 'file') {
    if (!source.file) fileError = 'Choose a PDF or TXT file.';
    else if (!documentTypeOf(source.file)) fileError = 'Choose a .pdf or .txt file.';
    else if (source.file.size === 0) fileError = 'The file is empty.';
    else if (source.file.size > MAX_DOCUMENT_BYTES) {
      fileError = 'The file can have up to 5,000,000 bytes.';
    }
  } else if (!source.text.trim()) {
    textError = 'Enter the source content.';
  } else if (source.text.length > MAX_SOURCE_TEXT_LENGTH) {
    textError = 'The source content can have up to 100,000 characters.';
  }
  return {
    file: fileError,
    text: textError,
    description:
      source.description.length > MAX_SOURCE_DESCRIPTION_LENGTH
        ? 'Description can have up to 4000 characters.'
        : undefined,
  };
}

export function hasDocumentErrors(errors: DocumentSourceErrors): boolean {
  return Boolean(errors.file || errors.text || errors.description);
}

export function usesDocument({
  sourceType,
  hasAdditionalDocument,
}: Pick<CreatePolicyFormValues, 'sourceType' | 'hasAdditionalDocument'>): boolean {
  return sourceType === 'document' || hasAdditionalDocument;
}

export function validateCreatePolicy(values: CreatePolicyFormValues): CreatePolicyErrors {
  return {
    name: validatePolicyName(values.name),
    description: validatePolicyDescription(values.description),
    document: usesDocument(values) ? validateDocumentSource(values.document) : {},
    definitionFile:
      values.sourceType === 'import' && !values.definitionFile ? 'Choose a JSON file.' : undefined,
    tags: validateBedrockTags(values.tags),
    kmsKey: validateKmsKeyDraft(values.kmsKey),
  };
}

export function hasAdvancedErrors(errors: CreatePolicyErrors): boolean {
  return Boolean(errors.kmsKey) || errors.tags.some(Boolean);
}

export function hasCreatePolicyErrors(errors: CreatePolicyErrors): boolean {
  return (
    Boolean(errors.name || errors.description || errors.definitionFile) ||
    hasDocumentErrors(errors.document) ||
    hasAdvancedErrors(errors)
  );
}

/** The build document: the chosen file's bytes, or the typed text as a .txt file. */
export async function readDocument(source: DocumentSourceValues): Promise<PolicyDocument> {
  const description = source.description.trim() || undefined;
  if (source.inputType === 'text' || !source.file) {
    return {
      name: TEXT_DOCUMENT_NAME,
      contentType: 'txt',
      contentBase64: encodeUtf8Base64(source.text),
      description,
    };
  }
  const bytes = new Uint8Array(await source.file.arrayBuffer());
  return {
    name: source.file.name,
    contentType: documentTypeOf(source.file) ?? 'txt',
    contentBase64: encodeBase64(bytes),
    description,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const DEFINITION_LISTS = ['types', 'variables', 'rules'] as const;

/**
 * The definition in a JSON text: its policyDefinition member (an exported file) or the text
 * itself. Throws when it holds no definition; the API checks the details. `source` begins the
 * messages.
 */
export function parsePolicyDefinition(text: string, source = 'The file'): PolicyDefinitionInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${source} is not valid JSON.`);
  }
  const definition =
    isRecord(parsed) && isRecord(parsed.policyDefinition) ? parsed.policyDefinition : parsed;
  if (
    !isRecord(definition) ||
    !DEFINITION_LISTS.some((key) => Array.isArray(definition[key])) ||
    DEFINITION_LISTS.some((key) => definition[key] !== undefined && !Array.isArray(definition[key]))
  ) {
    throw new Error(`${source} holds no policy definition with types, variables or rules.`);
  }
  return definition as PolicyDefinitionInput;
}

/**
 * A stored definition as a request sends it: null marks what the definition has not, which a
 * request leaves out. Only a variable always needs a description.
 */
export function definitionInput(definition: PolicyDefinition): PolicyDefinitionInput {
  const { version, types, variables, rules } = definition;
  return {
    version: version ?? undefined,
    types: types.map(({ name, description, values }) => ({
      name,
      description: description ?? undefined,
      values: values.map((value) => ({
        value: value.value,
        description: value.description ?? undefined,
      })),
    })),
    variables: variables.map(({ name, type, description }) => ({
      name,
      type,
      description: description ?? '',
    })),
    rules: rules.map(({ id, expression, alternateExpression }) => ({
      id,
      expression,
      alternateExpression: alternateExpression ?? undefined,
    })),
  };
}

/** A stored definition as JSON to edit, in the form of an exported file. */
export function definitionText(definition: PolicyDefinition): string {
  return JSON.stringify(definitionInput(definition), null, 2);
}
