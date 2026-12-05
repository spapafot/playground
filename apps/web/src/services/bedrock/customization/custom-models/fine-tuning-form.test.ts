import { describe, expect, it } from 'vitest';

import { toModelSelection } from '../../components/model-selection';
import { MODEL_OPTIONS, NOVA_MICRO_ID } from '../customization-test-data';
import {
  type FineTuningFormValues,
  hasFineTuningFormErrors,
  supportsFineTuning,
  toCreateFineTuningJobInput,
  toHyperParameters,
  validateCustomModelName,
  validateFineTuningForm,
  validateJobName,
} from './fine-tuning-form';

const [NOVA_MICRO, HAIKU] = MODEL_OPTIONS.models;

function validValues(overrides: Partial<FineTuningFormValues> = {}): FineTuningFormValues {
  return {
    model: NOVA_MICRO ? toModelSelection(NOVA_MICRO, null) : null,
    customModelName: 'lc-model',
    jobName: 'lc-job',
    trainingDataS3Uri: 's3://lc-bucket/train.jsonl',
    validationDataS3Uri: '',
    epochCount: '',
    batchSize: '',
    learningRate: '',
    outputDataS3Uri: 's3://lc-bucket/output/',
    serviceRole: { mode: 'existing', roleArn: 'arn:aws:iam::000000000000:role/lc' },
    ...overrides,
  };
}

describe('fine-tuning-form', () => {
  it('should offer only models whose catalog entry lists fine-tuning', () => {
    // Act
    const offered = MODEL_OPTIONS.models.filter(supportsFineTuning);

    // Assert
    expect(offered).toEqual([NOVA_MICRO]);
    expect(HAIKU && supportsFineTuning(HAIKU)).toBe(false);
  });

  it.each([
    ['lc-job.v1+2', true],
    ['a', true],
    ['', false],
    ['-job', false],
    ['lc_job', false],
    ['j'.repeat(64), false],
  ])('should check the job name %j (valid: %s)', (jobName, isValid) => {
    // Act
    const error = validateJobName(jobName);

    // Assert
    expect(error === null).toBe(isValid);
  });

  it.each([
    ['lc-model_1', true],
    ['model-', true],
    ['lc--model', false],
    ['lc.model', false],
    ['_model', false],
    ['m'.repeat(64), false],
  ])('should check the model name %j (valid: %s)', (name, isValid) => {
    // Act
    const error = validateCustomModelName(name);

    // Assert
    expect(error === null).toBe(isValid);
  });

  it('should accept a complete form with empty hyperparameters and no validation data', () => {
    // Act
    const errors = validateFineTuningForm(validValues());

    // Assert
    expect(hasFineTuningFormErrors(errors)).toBe(false);
  });

  it.each<[Partial<FineTuningFormValues>, keyof FineTuningFormValues]>([
    [{ epochCount: '1.5' }, 'epochCount'],
    [{ batchSize: '0' }, 'batchSize'],
    [{ learningRate: '-0.1' }, 'learningRate'],
    [{ learningRate: '0' }, 'learningRate'],
    [{ validationDataS3Uri: 'bucket/validation.jsonl' }, 'validationDataS3Uri'],
    [{ model: null }, 'model'],
  ])('should report %j on %s', (changes, field) => {
    // Act
    const errors = validateFineTuningForm(validValues(changes));

    // Assert
    expect(errors[field]).not.toBeNull();
  });

  it('should send only the filled hyperparameters, trimmed, and accept scientific notation', () => {
    // Act
    const hyperParameters = toHyperParameters(
      validValues({ epochCount: ' 3 ', batchSize: '', learningRate: '1e-5' }),
    );

    // Assert
    expect(hyperParameters).toEqual({ epochCount: '3', learningRate: '1e-5' });
    expect(validateFineTuningForm(validValues({ learningRate: '1e-5' })).learningRate).toBeNull();
  });

  it('should build the request with the base model id and leave out empty validation data', () => {
    // Arrange
    const values = validValues();

    // Act
    const input = values.model
      ? toCreateFineTuningJobInput(values, values.model, 'arn:aws:iam::000000000000:role/lc')
      : null;

    // Assert
    expect(input).toEqual({
      jobName: 'lc-job',
      customModelName: 'lc-model',
      baseModelIdentifier: NOVA_MICRO_ID,
      roleArn: 'arn:aws:iam::000000000000:role/lc',
      trainingDataS3Uri: 's3://lc-bucket/train.jsonl',
      validationDataS3Uri: undefined,
      outputDataS3Uri: 's3://lc-bucket/output/',
      hyperParameters: {},
    });
  });
});
