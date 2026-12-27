import { changedFields } from '../../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import {
  formatDataDeletionPolicy,
  validateDescription,
  validateResourceName,
  validateS3Uri,
} from './knowledge-bases-format';
import type {
  DataDeletionPolicy,
  DataSource,
  ParsingSettings,
  UpdateDataSourceInput,
} from './knowledge-bases-types';
import {
  formatParser,
  keyArnError,
  type ParserErrors,
  type ParserInstructions,
  validateParser,
} from './vector/data-source-form';
import type { TransientDataKey } from './vector/TransientDataKeyFields';

/** The fields of "Edit data source". */
export interface DataSourceEdit extends ParserInstructions, TransientDataKey {
  name: string;
  description: string;
  /** Empty for a data source that is not an S3 bucket. */
  s3Uri: string;
  /** Empty until a model is chosen. */
  parserModelArn: string;
  /** Null for a data source that was made without one. */
  dataDeletionPolicy: DataDeletionPolicy | null;
}

export interface DataSourceEditErrors extends ParserErrors {
  name?: string;
  description?: string;
  s3Uri?: string;
  kmsKeyArn?: string;
}

const PARSER_FIELDS = ['parser', 'parserModelArn', 'parserPrompt'] as const;
const KEY_FIELDS = ['usesOwnKey', 'kmsKeyArn'] as const;

export function toDataSourceEdit(dataSource: DataSource): DataSourceEdit {
  const { parsing, kmsKeyArn } = dataSource;
  const model = parsing?.strategy === 'BEDROCK_FOUNDATION_MODEL' ? parsing : null;
  return {
    name: dataSource.name,
    description: dataSource.description ?? '',
    s3Uri: dataSource.s3Uri ?? '',
    parser: parsing?.strategy ?? 'DEFAULT',
    parserModelArn: model?.modelArn ?? '',
    parserPrompt: model?.prompt ?? '',
    usesOwnKey: kmsKeyArn !== null,
    kmsKeyArn: kmsKeyArn ?? '',
    dataDeletionPolicy: dataSource.dataDeletionPolicy as DataDeletionPolicy | null,
  };
}

/** After a change elsewhere: the parser and the key each stay as the user sees them. */
export function reapplyDataSourceEdit(
  opened: DataSourceEdit,
  current: DataSourceEdit,
  reopened: DataSourceEdit,
): DataSourceEdit {
  return reapplyFields(opened, current, reopened, [PARSER_FIELDS, KEY_FIELDS]);
}

export function describeDataSourceEdit(values: DataSourceEdit): FieldTexts {
  const usesModel = values.parser === 'BEDROCK_FOUNDATION_MODEL';
  return {
    'Data source name': values.name,
    'Data source description': values.description,
    'S3 URI': values.s3Uri,
    'Parsing strategy': formatParser(values.parser),
    'Foundation model for parsing': usesModel ? values.parserModelArn : '',
    'Instructions for the parser': usesModel ? values.parserPrompt : '',
    'KMS Key for transient data storage': values.usesOwnKey
      ? values.kmsKeyArn
      : 'The default KMS key',
    'Data deletion policy': values.dataDeletionPolicy
      ? formatDataDeletionPolicy(values.dataDeletionPolicy)
      : '',
  };
}

/** Without the errors about stored values that the user left alone. */
export function validateDataSourceEdit(
  values: DataSourceEdit,
  opened: DataSourceEdit,
): DataSourceEditErrors {
  const errors: DataSourceEditErrors = {
    ...validateParser(values, values.parserModelArn !== ''),
    name: validateResourceName(values.name) ?? undefined,
    description: validateDescription(values.description) ?? undefined,
    s3Uri: validateS3Uri(values.s3Uri) ?? undefined,
    kmsKeyArn: values.usesOwnKey ? keyArnError(values.kmsKeyArn) : undefined,
  };
  return errorsOfChanges(errors, values, opened, {
    parserModel: PARSER_FIELDS,
    parserPrompt: PARSER_FIELDS,
    kmsKeyArn: KEY_FIELDS,
  });
}

function toParsing(values: DataSourceEdit): ParsingSettings | null {
  const { parser, parserModelArn, parserPrompt } = values;
  if (parser === 'DEFAULT') return null;
  if (parser !== 'BEDROCK_FOUNDATION_MODEL') return { strategy: parser };
  const prompt = parserPrompt.trim() === '' ? undefined : parserPrompt;
  return { strategy: parser, modelArn: parserModelArn, prompt };
}

function toSettings(values: DataSourceEdit) {
  return {
    name: values.name,
    description: values.description,
    s3Uri: values.s3Uri,
    parsing: toParsing(values),
    kmsKeyArn: values.usesOwnKey ? values.kmsKeyArn.trim() : null,
    dataDeletionPolicy: values.dataDeletionPolicy ?? undefined,
  };
}

/**
 * What the user changed, or null for nothing. The S3 URI (a bucket and a prefix) and the parser
 * (with its model and instructions) go with the state that they were changed from.
 */
export function toDataSourceChanges(
  opened: DataSourceEdit,
  values: DataSourceEdit,
  { s3Uri, parsing }: DataSource,
): UpdateDataSourceInput | null {
  const changes: UpdateDataSourceInput = changedFields(toSettings(opened), toSettings(values));
  if (Object.keys(changes).length === 0) return null;
  const loaded = {
    ...(changes.s3Uri !== undefined && { s3Uri }),
    ...(changes.parsing !== undefined && { parsing }),
  };
  return Object.keys(loaded).length > 0 ? { ...changes, loaded } : changes;
}
