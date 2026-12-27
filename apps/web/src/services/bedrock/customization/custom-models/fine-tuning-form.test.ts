import { describe, expect, it } from 'vitest';

import { hasErrors } from '../../components/form-errors';
import { toModelSelection } from '../../components/model-selection';
import { MODEL_OPTIONS, NOVA_MICRO_ID, ROLE_ARN } from '../customization-test-data';
import { defaultHyperparameters } from '../form/hyperparameters';
import {
  type FineTuningFormValues,
  initialFineTuningValues,
  supportsFineTuning,
  toCreateFineTuningJobInput,
  validateFineTuningForm,
} from './fine-tuning-form';

const [NOVA_MICRO] = MODEL_OPTIONS.models;

function validValues(overrides: Partial<FineTuningFormValues> = {}): FineTuningFormValues {
  return {
    ...initialFineTuningValues(),
    jobName: 'lc-job',
    customModelName: 'lc-model',
    model: NOVA_MICRO ? toModelSelection(NOVA_MICRO, null) : null,
    hyperParameters: defaultHyperparameters(NOVA_MICRO_ID),
    trainingDataS3Uri: 's3://lc-bucket/train.jsonl',
    outputDataS3Uri: 's3://lc-bucket/output/',
    ...overrides,
  };
}

describe('fine-tuning-form', () => {
  it('should offer only models whose catalog entry lists fine-tuning', () => {
    const offered = MODEL_OPTIONS.models.filter(supportsFineTuning);

    expect(offered.map(({ modelName }) => modelName)).toEqual(['Nova Micro', 'Nova Pro']);
  });

  it('should accept a complete form without validation data', () => {
    expect(hasErrors(validateFineTuningForm(validValues()))).toBe(false);
  });

  it('should ask for a model and the training data', () => {
    const errors = validateFineTuningForm(initialFineTuningValues());

    expect(errors.model).toBe('Select a source model.');
    expect(errors.trainingDataS3Uri).toBe('Enter the S3 location of the training data.');
    expect(errors.hyperParameters).toEqual({});
  });

  it('should report a hyperparameter outside the range of the model', () => {
    const hyperParameters = { ...defaultHyperparameters(NOVA_MICRO_ID), epochCount: '51' };

    const errors = validateFineTuningForm(validValues({ hyperParameters }));

    expect(errors.hyperParameters).toMatchObject({
      epochCount: 'Enter an integer between 1 and 50.',
      learningRate: undefined,
    });
  });

  it('should build the request with trimmed hyperparameters and without empty validation data', () => {
    const hyperParameters = { ...defaultHyperparameters(NOVA_MICRO_ID), epochCount: ' 3 ' };

    const input = toCreateFineTuningJobInput(validValues({ hyperParameters }), ROLE_ARN);

    expect(input).toEqual({
      customizationType: 'FINE_TUNING',
      jobName: 'lc-job',
      customModelName: 'lc-model',
      baseModelIdentifier: NOVA_MICRO_ID,
      roleArn: ROLE_ARN,
      trainingDataS3Uri: 's3://lc-bucket/train.jsonl',
      validationDataS3Uri: undefined,
      outputDataS3Uri: 's3://lc-bucket/output/',
      kmsKeyArn: undefined,
      vpc: undefined,
      hyperParameters: {
        epochCount: '3',
        batchSize: '1',
        learningRate: '0.00001',
        learningRateWarmupSteps: '10',
      },
    });
  });
});
