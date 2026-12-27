import type { ModelSelection } from '../../../components/model-selection';
import type { CreateEvaluationJobInput } from '../../build-assess-types';

export const MAX_CUSTOM_METRICS = 10;
export const MAX_RATINGS = 10;
const MAX_INSTRUCTIONS_LENGTH = 5000;
const MAX_RATING_TEXT_LENGTH = 100;
const METRIC_NAME_PATTERN = /^[0-9a-zA-Z-_.]{1,63}$/;

export type ScaleType = 'number' | 'string';

export interface RatingDraft {
  value: string;
  definition: string;
}

export interface CustomMetricDraft {
  name: string;
  instructions: string;
  hasRatingScale: boolean;
  scaleType: ScaleType;
  ratings: RatingDraft[];
}

export interface CustomMetricsValues {
  evaluatorModel: ModelSelection | null;
  metrics: CustomMetricDraft[];
}

export interface CustomMetricErrors {
  name?: string;
  instructions?: string;
  ratings: { value?: string; definition?: string }[];
}

export interface CustomMetricsErrors {
  evaluatorModel?: string;
  metrics: CustomMetricErrors[];
}

export const NO_CUSTOM_METRICS: CustomMetricsValues = { evaluatorModel: null, metrics: [] };

export const EMPTY_RATING: RatingDraft = { value: '', definition: '' };

export const NEW_CUSTOM_METRIC: CustomMetricDraft = {
  name: '',
  instructions: '',
  hasRatingScale: true,
  scaleType: 'number',
  ratings: [EMPTY_RATING, EMPTY_RATING],
};

function nameError(name: string, otherNames: readonly string[]): string | undefined {
  if (!METRIC_NAME_PATTERN.test(name)) {
    return 'Use up to 63 letters, numbers, hyphens, underscores and periods.';
  }
  return otherNames.includes(name) ? 'Another custom metric has this name.' : undefined;
}

function instructionsError(instructions: string, requiredVariable: string): string | undefined {
  if (instructions.length > MAX_INSTRUCTIONS_LENGTH) {
    return `The instructions can have up to ${MAX_INSTRUCTIONS_LENGTH} characters.`;
  }
  return instructions.includes(`{{${requiredVariable}}}`)
    ? undefined
    : `The instructions must contain {{${requiredVariable}}}.`;
}

function ratingValueError(value: string, scaleType: ScaleType): string | undefined {
  const text = value.trim();
  if (!text) return 'Enter a value.';
  if (scaleType === 'number') {
    return Number.isFinite(Number(text)) ? undefined : 'Enter a number.';
  }
  return text.length <= MAX_RATING_TEXT_LENGTH ? undefined : 'Use up to 100 characters.';
}

function ratingDefinitionError(definition: string): string | undefined {
  if (!definition.trim()) return 'Enter a description.';
  return definition.trim().length <= MAX_RATING_TEXT_LENGTH
    ? undefined
    : 'Use up to 100 characters.';
}

/** `requiredVariable` is the part of the record that the evaluator model must get to see. */
export function validateCustomMetrics(
  { evaluatorModel, metrics }: CustomMetricsValues,
  requiredVariable: string,
): CustomMetricsErrors {
  return {
    evaluatorModel:
      metrics.length > 0 && !evaluatorModel
        ? 'Select an evaluator model for the custom metrics.'
        : undefined,
    metrics: metrics.map(({ name, instructions, hasRatingScale, scaleType, ratings }, index) => ({
      name: nameError(
        name,
        metrics.slice(0, index).map((metric) => metric.name),
      ),
      instructions: instructionsError(instructions, requiredVariable),
      ratings: hasRatingScale
        ? ratings.map(({ value, definition }) => ({
            value: ratingValueError(value, scaleType),
            definition: ratingDefinitionError(definition),
          }))
        : [],
    })),
  };
}

export function toCustomMetricsInput({
  evaluatorModel,
  metrics,
}: CustomMetricsValues): CreateEvaluationJobInput['customMetrics'] {
  if (!evaluatorModel || metrics.length === 0) return undefined;
  return {
    evaluatorModelIdentifier: evaluatorModel.invocationId,
    metrics: metrics.map(({ name, instructions, hasRatingScale, scaleType, ratings }) => ({
      name,
      instructions,
      ratingScale: hasRatingScale
        ? ratings.map(({ value, definition }) => ({
            definition: definition.trim(),
            value: scaleType === 'number' ? Number(value) : value.trim(),
          }))
        : undefined,
    })),
  };
}
