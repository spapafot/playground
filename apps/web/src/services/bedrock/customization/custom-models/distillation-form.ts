import type { FoundationModel } from '../../bedrock-types';
import type { ModelSelection } from '../../components/model-selection';
import type { CreateDistillationJobInput, MetadataFilter } from '../customization-types';
import {
  type CommonJobErrors,
  type CommonJobValues,
  initialCommonJobValues,
  toCommonJobInput,
  validateCommonJobValues,
  validateRequiredUri,
} from '../form/common-job-form';

/** The students that the console offers for a teacher. The emulator accepts any pair. */
const STUDENTS_OF_TEACHER: Readonly<Record<string, readonly string[]>> = {
  'amazon.nova-pro-v1:0': ['amazon.nova-lite-v1:0', 'amazon.nova-micro-v1:0'],
};

export const MIN_RESPONSE_LENGTH = 1;
export const MAX_RESPONSE_LENGTH = 5120;
const DEFAULT_RESPONSE_LENGTH = 4096;
export const MAX_METADATA_FILTERS = 16;
const INTEGER_PATTERN = /^\d+$/;
// Bedrock's rule for the keys and values of request metadata
const METADATA_PATTERN = /^[a-zA-Z0-9\s._:/=+$@-]{1,256}$/;
const METADATA_ERROR =
  'Use up to 256 letters, numbers, spaces and the characters . _ : / = + $ @ -';

export type InputSource = 'dataset' | 'logs';

export interface DistillationFormValues extends CommonJobValues {
  teacher: ModelSelection | null;
  studentModelId: string | null;
  maxResponseLength: string;
  source: InputSource;
  datasetS3Uri: string;
  logsS3Uri: string;
  metadataFilters: MetadataFilter[];
  usesResponses: boolean;
}

export interface MetadataFilterErrors {
  key?: string;
  value?: string;
}

export interface DistillationFormErrors extends CommonJobErrors {
  teacher?: string;
  studentModelId?: string;
  maxResponseLength?: string;
  datasetS3Uri?: string;
  logsS3Uri?: string;
  metadataFilters?: MetadataFilterErrors[];
}

export function isTeacher({ modelId }: FoundationModel): boolean {
  return modelId in STUDENTS_OF_TEACHER;
}

/** The catalog's models that this teacher can train. */
export function studentsOf(
  teacher: ModelSelection | null,
  models: readonly FoundationModel[],
): FoundationModel[] {
  const studentIds = teacher ? (STUDENTS_OF_TEACHER[teacher.model.modelId] ?? []) : [];
  return models.filter(({ modelId }) => studentIds.includes(modelId));
}

export function initialDistillationValues(): DistillationFormValues {
  return {
    ...initialCommonJobValues('distillation-job', 'distilled-model'),
    teacher: null,
    studentModelId: null,
    maxResponseLength: String(DEFAULT_RESPONSE_LENGTH),
    source: 'dataset',
    datasetS3Uri: '',
    logsS3Uri: '',
    metadataFilters: [],
    usesResponses: false,
  };
}

function responseLengthError(value: string): string | undefined {
  const isValid =
    INTEGER_PATTERN.test(value.trim()) &&
    Number(value) >= MIN_RESPONSE_LENGTH &&
    Number(value) <= MAX_RESPONSE_LENGTH;
  return isValid
    ? undefined
    : `Enter an integer between ${MIN_RESPONSE_LENGTH} and ${MAX_RESPONSE_LENGTH}.`;
}

function metadataError(text: string, missing: string): string | undefined {
  if (!text) return missing;
  return METADATA_PATTERN.test(text) ? undefined : METADATA_ERROR;
}

/** Only for the chosen source: the fields of the other one are hidden. */
function validateSource(values: DistillationFormValues) {
  if (values.source === 'dataset') {
    return {
      datasetS3Uri: validateRequiredUri(
        values.datasetS3Uri,
        'Enter the S3 location of the input dataset.',
      ),
    };
  }
  return {
    logsS3Uri: validateRequiredUri(
      values.logsS3Uri,
      'Enter the S3 location of the invocation logs.',
    ),
    metadataFilters: values.metadataFilters.map(({ key, value }) => ({
      key: metadataError(key, 'Enter a key.'),
      value: metadataError(value, 'Enter a value.'),
    })),
  };
}

export function validateDistillationForm(values: DistillationFormValues): DistillationFormErrors {
  return {
    ...validateCommonJobValues(values),
    teacher: values.teacher ? undefined : 'Select a teacher model.',
    studentModelId: values.studentModelId ? undefined : 'Select a student model.',
    maxResponseLength: responseLengthError(values.maxResponseLength),
    ...validateSource(values),
  };
}

export function toCreateDistillationJobInput(
  values: DistillationFormValues,
  roleArn: string,
): CreateDistillationJobInput {
  const { logsS3Uri, usesResponses, metadataFilters } = values;
  return {
    ...toCommonJobInput(values, roleArn),
    customizationType: 'DISTILLATION',
    baseModelIdentifier: values.studentModelId ?? '',
    teacherModelIdentifier: values.teacher?.invocationId ?? '',
    maxResponseLength: Number(values.maxResponseLength),
    trainingData:
      values.source === 'dataset'
        ? { s3Uri: values.datasetS3Uri }
        : { invocationLogs: { s3Uri: logsS3Uri, usesResponses, metadataFilters } },
  };
}
