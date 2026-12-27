import { describe, expect, it } from 'vitest';

import { hasErrors } from '../../components/form-errors';
import { toModelSelection } from '../../components/model-selection';
import { MODEL_OPTIONS, NOVA_MICRO_ID, NOVA_PRO_ID, ROLE_ARN } from '../customization-test-data';
import {
  type DistillationFormValues,
  initialDistillationValues,
  isTeacher,
  studentsOf,
  toCreateDistillationJobInput,
  validateDistillationForm,
} from './distillation-form';

const NOVA_PRO = MODEL_OPTIONS.models.find(({ modelId }) => modelId === NOVA_PRO_ID);
const TEACHER = NOVA_PRO ? toModelSelection(NOVA_PRO, null) : null;

function validValues(overrides: Partial<DistillationFormValues> = {}): DistillationFormValues {
  return {
    ...initialDistillationValues(),
    teacher: TEACHER,
    studentModelId: NOVA_MICRO_ID,
    datasetS3Uri: 's3://lc-bucket/prompts.jsonl',
    outputDataS3Uri: 's3://lc-bucket/output/',
    ...overrides,
  };
}

const FROM_LOGS: Partial<DistillationFormValues> = {
  source: 'logs',
  datasetS3Uri: '',
  logsS3Uri: 's3://lc-bucket/logs/',
};

describe('distillation-form', () => {
  it('should offer Nova Pro as a teacher and the smaller models as its students', () => {
    expect(MODEL_OPTIONS.models.filter(isTeacher)).toEqual([NOVA_PRO]);
    expect(studentsOf(TEACHER, MODEL_OPTIONS.models).map(({ modelId }) => modelId)).toEqual([
      NOVA_MICRO_ID,
    ]);
    expect(studentsOf(null, MODEL_OPTIONS.models)).toEqual([]);
  });

  it('should ask for the models and the dataset', () => {
    const errors = validateDistillationForm(initialDistillationValues());

    expect(errors).toMatchObject({
      teacher: 'Select a teacher model.',
      studentModelId: 'Select a student model.',
      datasetS3Uri: 'Enter the S3 location of the input dataset.',
    });
    expect(hasErrors(validateDistillationForm(validValues()))).toBe(false);
  });

  it.each([
    ['1', true],
    ['5120', true],
    ['0', false],
    ['5121', false],
    ['1.5', false],
    ['', false],
  ])('should check the response length %j (valid: %s)', (maxResponseLength, isValid) => {
    const { maxResponseLength: error } = validateDistillationForm(
      validValues({ maxResponseLength }),
    );

    expect(error === undefined).toBe(isValid);
  });

  it('should check only the fields of the chosen source', () => {
    const fromLogs = validValues({
      ...FROM_LOGS,
      logsS3Uri: '',
      metadataFilters: [{ key: '', condition: 'equals', value: 'a|b' }],
    });

    expect(validateDistillationForm(fromLogs)).toMatchObject({
      logsS3Uri: 'Enter the S3 location of the invocation logs.',
      metadataFilters: [{ key: 'Enter a key.', value: expect.stringContaining('Use up to 256') }],
    });
    expect(hasErrors(validateDistillationForm({ ...fromLogs, ...validValues() }))).toBe(false);
  });

  it('should send the dataset or the logs, whichever was chosen', () => {
    const metadataFilters = [{ key: 'team', condition: 'notEquals' as const, value: 'lab' }];

    const fromDataset = toCreateDistillationJobInput(
      validValues({ metadataFilters, logsS3Uri: 's3://left/over' }),
      ROLE_ARN,
    );
    const fromLogs = toCreateDistillationJobInput(
      validValues({ ...FROM_LOGS, metadataFilters, usesResponses: true }),
      ROLE_ARN,
    );

    expect(fromDataset).toMatchObject({
      customizationType: 'DISTILLATION',
      baseModelIdentifier: NOVA_MICRO_ID,
      teacherModelIdentifier: NOVA_PRO_ID,
      maxResponseLength: 4096,
    });
    expect(fromDataset.trainingData).toEqual({ s3Uri: 's3://lc-bucket/prompts.jsonl' });
    expect(fromLogs.trainingData).toEqual({
      invocationLogs: { s3Uri: 's3://lc-bucket/logs/', usesResponses: true, metadataFilters },
    });
  });
});
