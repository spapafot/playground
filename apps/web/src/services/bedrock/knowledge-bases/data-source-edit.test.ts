import { describe, expect, it } from 'vitest';

import { hasErrors } from '../components/form-errors';
import {
  type DataSourceEdit,
  describeDataSourceEdit,
  reapplyDataSourceEdit,
  toDataSourceChanges,
  toDataSourceEdit,
  validateDataSourceEdit,
} from './data-source-edit';
import { dataSource } from './knowledge-bases-test-data';

const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0';
const OTHER_MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

const STORED = dataSource({
  type: 'S3',
  description: 'HR documents',
  parsing: { strategy: 'BEDROCK_FOUNDATION_MODEL', modelArn: MODEL_ARN, prompt: ' Read tables. ' },
  kmsKeyArn: KEY_ARN,
});

function changesOf(changes: Partial<DataSourceEdit>, stored = STORED) {
  const opened = toDataSourceEdit(stored);
  return toDataSourceChanges(opened, { ...opened, ...changes }, stored);
}

describe('toDataSourceChanges', () => {
  it('should answer null when nothing changed', () => {
    expect(changesOf({})).toBeNull();
  });

  it('should send a single setting alone', () => {
    expect(changesOf({ description: '' })).toEqual({ description: '' });
    expect(changesOf({ usesOwnKey: false })).toEqual({ kmsKeyArn: null });
    expect(changesOf({ dataDeletionPolicy: 'RETAIN' })).toEqual({ dataDeletionPolicy: 'RETAIN' });
  });

  it('should send the location and the parser with the state that they were changed from', () => {
    expect(changesOf({ s3Uri: 's3://lc-docs/new/' })).toEqual({
      s3Uri: 's3://lc-docs/new/',
      loaded: { s3Uri: STORED.s3Uri },
    });
    expect(changesOf({ parserModelArn: OTHER_MODEL_ARN })).toEqual({
      parsing: {
        strategy: 'BEDROCK_FOUNDATION_MODEL',
        modelArn: OTHER_MODEL_ARN,
        prompt: ' Read tables. ',
      },
      loaded: { parsing: STORED.parsing },
    });
  });

  it('should send null for the default parser', () => {
    expect(changesOf({ parser: 'DEFAULT' })).toEqual({
      parsing: null,
      loaded: { parsing: STORED.parsing },
    });
  });

  it('should send no blank instructions', () => {
    expect(changesOf({ parserPrompt: '  ' })?.parsing).toEqual({
      strategy: 'BEDROCK_FOUNDATION_MODEL',
      modelArn: MODEL_ARN,
      prompt: undefined,
    });
  });
});

describe('validateDataSourceEdit', () => {
  it('should accept stored values that the form would refuse', () => {
    const opened = toDataSourceEdit(
      dataSource({ type: 'CUSTOM', name: 'a__b', s3Uri: null, kmsKeyArn: 'alias/lc' }),
    );

    expect(hasErrors(validateDataSourceEdit({ ...opened, description: 'New' }, opened))).toBe(
      false,
    );
  });

  it('should ask for a model when the parser becomes a foundation model', () => {
    const opened = toDataSourceEdit(dataSource({ type: 'S3' }));
    const values = { ...opened, parser: 'BEDROCK_FOUNDATION_MODEL' as const };

    expect(validateDataSourceEdit(values, opened)).toEqual({
      parserModel: 'Select a model for parsing.',
    });
  });
});

describe('reapplyDataSourceEdit', () => {
  it('should keep the parser as the user sees it and take over the other settings', () => {
    // Arrange
    const opened = toDataSourceEdit(STORED);
    const current = { ...opened, parserPrompt: 'Read pictures.' };
    const reopened = toDataSourceEdit({ ...STORED, name: 'renamed', parsing: null });

    // Act
    const values = reapplyDataSourceEdit(opened, current, reopened);

    // Assert
    expect(values).toEqual({ ...current, name: 'renamed' });
  });
});

describe('describeDataSourceEdit', () => {
  it('should name no model and instructions for a parser without them', () => {
    const texts = describeDataSourceEdit({ ...toDataSourceEdit(STORED), parser: 'DEFAULT' });

    expect(texts).toMatchObject({
      'Parsing strategy': 'Amazon Bedrock default parser',
      'Foundation model for parsing': '',
      'Instructions for the parser': '',
    });
  });
});
