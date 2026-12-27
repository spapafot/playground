import { describe, expect, it } from 'vitest';

import { hasErrors } from '../../components/form-errors';
import { toModelSelection } from '../../components/model-selection';
import {
  canParse,
  type DataSourceDraft,
  initialDataSource,
  toVectorDataSourceInput,
  validateDataSource,
} from './data-source-form';
import { NOVA_LITE, TITAN_IMAGE, TITAN_V2 } from './vector-test-data';

const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

function draft(changes: Partial<DataSourceDraft> = {}): DataSourceDraft {
  return { ...initialDataSource('docs'), s3Uri: 's3://lc-docs/', ...changes };
}

describe('validateDataSource', () => {
  it('should accept a name and an S3 URI with the defaults', () => {
    expect(hasErrors(validateDataSource(draft()))).toBe(false);
  });

  it('should ask for the model of the foundation model parser', () => {
    const errors = validateDataSource(draft({ parser: 'BEDROCK_FOUNDATION_MODEL' }));

    expect(errors.parserModel).toBe('Select a model for parsing.');
  });

  it('should check the instructions only for the foundation model parser', () => {
    const parserPrompt = 'x'.repeat(10_001);

    expect(validateDataSource(draft({ parserPrompt })).parserPrompt).toBeUndefined();
    expect(
      validateDataSource(draft({ parser: 'BEDROCK_FOUNDATION_MODEL', parserPrompt })).parserPrompt,
    ).toBe('The instructions can have up to 10,000 characters.');
  });

  it('should ask for a key only when the encryption settings are customized', () => {
    expect(validateDataSource(draft({ kmsKeyArn: 'x' })).kmsKeyArn).toBeUndefined();
    expect(validateDataSource(draft({ usesOwnKey: true })).kmsKeyArn).toBe(
      'Choose a KMS key or enter its ARN.',
    );
  });
});

describe('toVectorDataSourceInput', () => {
  it('should leave out everything that stays at the default', () => {
    expect(toVectorDataSourceInput(draft())).toEqual({
      type: 'S3',
      name: 'docs',
      s3Uri: 's3://lc-docs/',
      dataDeletionPolicy: 'DELETE',
    });
  });

  it('should send the parser, its trimmed instructions, the key and the policy', () => {
    const input = toVectorDataSourceInput(
      draft({
        parser: 'BEDROCK_FOUNDATION_MODEL',
        parserModel: toModelSelection(NOVA_LITE, null),
        parserPrompt: '  Read the tables.  ',
        usesOwnKey: true,
        kmsKeyArn: KEY_ARN,
        dataDeletionPolicy: 'RETAIN',
      }),
    );

    expect(input).toMatchObject({
      parsing: {
        strategy: 'BEDROCK_FOUNDATION_MODEL',
        modelArn: NOVA_LITE.modelArn,
        prompt: 'Read the tables.',
      },
      kmsKeyArn: KEY_ARN,
      dataDeletionPolicy: 'RETAIN',
    });
  });

  it('should not send a model that was chosen before another parser', () => {
    const input = toVectorDataSourceInput(
      draft({
        parser: 'BEDROCK_DATA_AUTOMATION',
        parserModel: toModelSelection(NOVA_LITE, null),
      }),
    );

    expect(input.parsing).toEqual({ strategy: 'BEDROCK_DATA_AUTOMATION' });
  });
});

describe('canParse', () => {
  it('should offer only models that read images and write text', () => {
    expect(canParse(NOVA_LITE)).toBe(true);
    expect(canParse(TITAN_IMAGE)).toBe(false);
    expect(canParse(TITAN_V2)).toBe(false);
  });
});
