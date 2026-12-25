import type { FoundationModel } from '../../bedrock-types';
import type { ModelSelection } from '../../components/model-selection';
import type { CreateFineTuningJobInput } from '../customization-types';
import {
  type CommonJobErrors,
  type CommonJobValues,
  initialCommonJobValues,
  toCommonJobInput,
  validateCommonJobValues,
  validateOptionalUri,
  validateRequiredUri,
} from '../form/common-job-form';
import { hyperparametersOf, validateHyperparameter } from '../form/hyperparameters';

export interface FineTuningFormValues extends CommonJobValues {
  model: ModelSelection | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string;
  validationDataS3Uri: string;
}

export interface FineTuningFormErrors extends CommonJobErrors {
  model?: string;
  hyperParameters: Record<string, string | undefined>;
  trainingDataS3Uri?: string;
  validationDataS3Uri?: string;
}

/** The models the emulator fine-tunes: their catalog entry lists FINE_TUNING. */
export function supportsFineTuning(model: FoundationModel): boolean {
  return model.customizationsSupported.includes('FINE_TUNING');
}

export function initialFineTuningValues(): FineTuningFormValues {
  return {
    ...initialCommonJobValues('fine-tuning-job', 'fine-tuned-model'),
    model: null,
    hyperParameters: {},
    trainingDataS3Uri: '',
    validationDataS3Uri: '',
  };
}

export function validateFineTuningForm(values: FineTuningFormValues): FineTuningFormErrors {
  const hyperparameters = values.model ? hyperparametersOf(values.model.model.modelId) : [];
  return {
    ...validateCommonJobValues(values),
    model: values.model ? undefined : 'Select a source model.',
    hyperParameters: Object.fromEntries(
      hyperparameters.map((hyperparameter) => [
        hyperparameter.name,
        validateHyperparameter(hyperparameter, values.hyperParameters[hyperparameter.name] ?? ''),
      ]),
    ),
    trainingDataS3Uri: validateRequiredUri(
      values.trainingDataS3Uri,
      'Enter the S3 location of the training data.',
    ),
    validationDataS3Uri: validateOptionalUri(values.validationDataS3Uri),
  };
}

export function toCreateFineTuningJobInput(
  values: FineTuningFormValues,
  roleArn: string,
): CreateFineTuningJobInput {
  return {
    ...toCommonJobInput(values, roleArn),
    customizationType: 'FINE_TUNING',
    baseModelIdentifier: values.model?.model.modelId ?? '',
    trainingDataS3Uri: values.trainingDataS3Uri,
    validationDataS3Uri: values.validationDataS3Uri || undefined,
    hyperParameters: Object.fromEntries(
      Object.entries(values.hyperParameters).map(([name, value]) => [name, value.trim()]),
    ),
  };
}
