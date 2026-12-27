import type { FoundationModel } from '../../bedrock-types';
import { isKmsKeyArn } from '../../components/kms-key-arn';
import type { ModelSelection } from '../../components/model-selection';
import { validateResourceName, validateS3Uri } from '../knowledge-bases-format';
import type {
  CreateDataSourceInput,
  DataDeletionPolicy,
  ParsingSettings,
} from '../knowledge-bases-types';
import {
  type ChunkingDraft,
  type ChunkingErrors,
  DEFAULT_CHUNKING,
  toChunkingSettings,
  validateChunking,
} from './chunking-form';

const MAX_PARSER_PROMPT_LENGTH = 10_000;

export type ParserChoice = 'DEFAULT' | ParsingSettings['strategy'];

const PARSER_LABELS: Record<ParserChoice, string> = {
  DEFAULT: 'Amazon Bedrock default parser',
  BEDROCK_DATA_AUTOMATION: 'Amazon Bedrock Data Automation as parser',
  BEDROCK_FOUNDATION_MODEL: 'Foundation models as a parser',
};

/** A data source of a Knowledge Base with a vector store. */
export interface DataSourceDraft {
  type: CreateDataSourceInput['type'];
  name: string;
  /** Only for Amazon S3. */
  s3Uri: string;
  parser: ParserChoice;
  parserModel: ModelSelection | null;
  /** Empty for the prompt of Bedrock. */
  parserPrompt: string;
  chunking: ChunkingDraft;
  usesOwnKey: boolean;
  kmsKeyArn: string;
  dataDeletionPolicy: DataDeletionPolicy;
}

export interface DataSourceErrors {
  name?: string;
  s3Uri?: string;
  parserModel?: string;
  parserPrompt?: string;
  chunking: ChunkingErrors;
  kmsKeyArn?: string;
}

export function initialDataSource(name: string): DataSourceDraft {
  return {
    type: 'S3',
    name,
    s3Uri: '',
    parser: 'DEFAULT',
    parserModel: null,
    parserPrompt: '',
    chunking: DEFAULT_CHUNKING,
    usesOwnKey: false,
    kmsKeyArn: '',
    dataDeletionPolicy: 'DELETE',
  };
}

export function formatParser(parser: ParserChoice | undefined): string {
  return PARSER_LABELS[parser ?? 'DEFAULT'];
}

/** A parser reads pages as images and answers with text. */
export function canParse({ inputModalities, outputModalities }: FoundationModel): boolean {
  return inputModalities.includes('IMAGE') && outputModalities.includes('TEXT');
}

export function keyArnError(kmsKeyArn: string): string | undefined {
  return isKmsKeyArn(kmsKeyArn) ? undefined : 'Choose a KMS key or enter its ARN.';
}

export function validateDataSource(draft: DataSourceDraft): DataSourceErrors {
  const usesModel = draft.parser === 'BEDROCK_FOUNDATION_MODEL';
  return {
    name: validateResourceName(draft.name) ?? undefined,
    s3Uri: draft.type === 'S3' ? (validateS3Uri(draft.s3Uri) ?? undefined) : undefined,
    parserModel: usesModel && !draft.parserModel ? 'Select a model for parsing.' : undefined,
    parserPrompt:
      usesModel && draft.parserPrompt.trim().length > MAX_PARSER_PROMPT_LENGTH
        ? 'The instructions can have up to 10,000 characters.'
        : undefined,
    chunking: validateChunking(draft.chunking),
    kmsKeyArn: draft.usesOwnKey ? keyArnError(draft.kmsKeyArn) : undefined,
  };
}

function toParsingSettings(draft: DataSourceDraft): ParsingSettings | undefined {
  if (draft.parser === 'BEDROCK_DATA_AUTOMATION') return { strategy: draft.parser };
  if (draft.parser === 'DEFAULT' || !draft.parserModel) return undefined;
  return {
    strategy: draft.parser,
    modelArn: draft.parserModel.invocationArn,
    prompt: draft.parserPrompt.trim() || undefined,
  };
}

export function toVectorDataSourceInput(draft: DataSourceDraft): CreateDataSourceInput {
  const settings = {
    name: draft.name,
    dataDeletionPolicy: draft.dataDeletionPolicy,
    chunking: toChunkingSettings(draft.chunking),
    parsing: toParsingSettings(draft),
    kmsKeyArn: draft.usesOwnKey ? draft.kmsKeyArn.trim() : undefined,
  };
  return draft.type === 'S3'
    ? { type: draft.type, s3Uri: draft.s3Uri, ...settings }
    : { type: draft.type, ...settings };
}
