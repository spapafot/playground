import { EMPTY_VALUE } from '../../../config';
import type { ModelOptions } from '../bedrock-types';
import type { StatusDisplay } from '../bedrock-format';
import type { Distillation } from './customization-types';
export { formatUtcOffset } from '../bedrock-format';

export type { StatusDisplay };

const MODEL_STATUSES: Record<string, StatusDisplay> = {
  Active: { type: 'success', label: 'Active' },
  Creating: { type: 'in-progress', label: 'Creating' },
  Failed: { type: 'error', label: 'Failed' },
};

const JOB_STATUSES: Record<string, StatusDisplay> = {
  InProgress: { type: 'in-progress', label: 'In progress' },
  Completed: { type: 'success', label: 'Completed' },
  Failed: { type: 'error', label: 'Failed' },
  Stopping: { type: 'in-progress', label: 'Stopping' },
  Stopped: { type: 'stopped', label: 'Stopped' },
};

export function modelStatus(status: string | null): StatusDisplay | null {
  if (!status) return null;
  return MODEL_STATUSES[status] ?? { type: 'info', label: status };
}

export function jobStatus(status: string | null): StatusDisplay | null {
  if (!status) return null;
  return JOB_STATUSES[status] ?? { type: 'info', label: status };
}

/** The console calls a running copy "Copying". */
export function copyJobStatus(status: string | null): StatusDisplay | null {
  return status === 'InProgress' ? { type: 'in-progress', label: 'Copying' } : jobStatus(status);
}

/** StopModelCustomizationJob refuses any other status (400 "no longer active"). */
export function isJobStoppable(status: string | null): boolean {
  return status === 'InProgress';
}

/** Statuses that still change by themselves, so the pages refresh. */
export function isJobRunning(status: string | null): boolean {
  return status === 'InProgress' || status === 'Stopping';
}

const CUSTOMIZATION_TYPES: Record<string, string> = {
  FINE_TUNING: 'Supervised fine-tuning',
  CONTINUED_PRE_TRAINING: 'Continued pre-training',
  DISTILLATION: 'Distillation',
  REINFORCEMENT_FINE_TUNING: 'Reinforcement fine-tuning',
  IMPORTED: 'Imported',
};

export function formatCustomizationType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return CUSTOMIZATION_TYPES[type] ?? type;
}

const HYPERPARAMETER_LABELS: Record<string, string> = {
  epochCount: 'Epochs',
  batchSize: 'Batch size',
  learningRate: 'Learning rate',
  learningRateWarmupSteps: 'Learning rate warmup steps',
  learningRateMultiplier: 'Learning rate multiplier',
  earlyStoppingThreshold: 'Early stopping threshold',
  earlyStoppingPatience: 'Early stopping patience',
  evalPercentage: 'Evaluation percentage',
};

export function formatHyperparameterName(name: string): string {
  return HYPERPARAMETER_LABELS[name] ?? name;
}

const HYPERPARAMETER_ORDER = Object.keys(HYPERPARAMETER_LABELS);

/** Known hyperparameters in the console's order (epochs first), then the rest by name. */
export function sortHyperparameters(
  hyperParameters: Readonly<Record<string, string>>,
): [string, string][] {
  const rank = (name: string) => {
    const index = HYPERPARAMETER_ORDER.indexOf(name);
    return index === -1 ? HYPERPARAMETER_ORDER.length : index;
  };
  return Object.entries(hyperParameters).sort(
    ([first], [second]) => rank(first) - rank(second) || first.localeCompare(second),
  );
}

/** "000007aa1nj0" for a custom model or job ARN: the part after the last "/". */
export function arnLastSegment(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

export interface BaseModelLookup {
  /** The catalog name of a base model id, or the id when the catalog lacks it. */
  name: (modelId: string | null) => string;
}

export function buildBaseModelLookup(options: ModelOptions | undefined): BaseModelLookup {
  const models = new Map((options?.models ?? []).map((model) => [model.modelId, model]));
  return {
    name: (modelId) => (modelId ? (models.get(modelId)?.modelName ?? modelId) : EMPTY_VALUE),
  };
}

/** The models that a job or its result names: a distillation job has a teacher and a student. */
export function sourceModelItems(
  baseModelLabel: string,
  { baseModelId, distillation }: { baseModelId: string | null; distillation: Distillation | null },
  baseModels: BaseModelLookup,
): { label: string; value: string }[] {
  if (!distillation) return [{ label: baseModelLabel, value: baseModels.name(baseModelId) }];
  const { teacherModelIdentifier, maxResponseLength } = distillation;
  return [
    {
      label: 'Teacher model',
      value: baseModels.name(teacherModelIdentifier && arnLastSegment(teacherModelIdentifier)),
    },
    { label: 'Student model', value: baseModels.name(baseModelId) },
    {
      label: 'Max response length',
      value: maxResponseLength === null ? EMPTY_VALUE : String(maxResponseLength),
    },
  ];
}
