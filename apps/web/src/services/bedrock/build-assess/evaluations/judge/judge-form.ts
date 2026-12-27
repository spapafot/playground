import type { ModelSelection } from '../../../components/model-selection';
import type { CreateEvaluationJobInput, EvaluationSource } from '../../build-assess-types';
import {
  type CommonEvaluationErrors,
  type CommonEvaluationValues,
  datasetNameOf,
  datasetUriError,
  initialCommonValues,
  sourceNameError,
  toCommonInput,
  validateCommonValues,
} from '../form/common-form';
import {
  type CustomMetricsErrors,
  type CustomMetricsValues,
  NO_CUSTOM_METRICS,
  toCustomMetricsInput,
  validateCustomMetrics,
} from '../form/custom-metrics';

const JOB_NAME_PREFIX = 'evaluation-job-quick-start';
export const MAX_DESCRIPTION_LENGTH = 200;
/** What the instructions of a custom metric can contain; the evaluator must see the response. */
export const JUDGE_VARIABLES = ['prompt', 'prediction', 'ground_truth'] as const;
const REQUIRED_VARIABLE = 'prediction';
/** The guide's "General" is not a task type of the API's enum. */
const TASK_TYPE = 'Generation';

export type JudgeSourceType = 'model' | 'ownModelResponses';

export interface JudgeValues extends CommonEvaluationValues {
  evaluatorModel: ModelSelection | null;
  sourceType: JudgeSourceType;
  model: ModelSelection | null;
  sourceName: string;
  metrics: string[];
  customMetrics: CustomMetricsValues;
  datasetS3Uri: string;
}

export interface JudgeErrors extends CommonEvaluationErrors {
  evaluatorModel?: string;
  model?: string;
  sourceName?: string;
  metrics?: string;
  customMetrics: CustomMetricsErrors;
  datasetS3Uri?: string;
}

export function initialJudgeValues(now: Date): JudgeValues {
  return {
    ...initialCommonValues(JOB_NAME_PREFIX, now),
    evaluatorModel: null,
    sourceType: 'model',
    model: null,
    sourceName: '',
    metrics: ['Builtin.Helpfulness', 'Builtin.Harmfulness'],
    customMetrics: NO_CUSTOM_METRICS,
    datasetS3Uri: '',
  };
}

export function validateJudgeForm(values: JudgeValues): JudgeErrors {
  const evaluatesModel = values.sourceType === 'model';
  const metricCount = values.metrics.length + values.customMetrics.metrics.length;
  return {
    ...validateCommonValues(values, MAX_DESCRIPTION_LENGTH),
    evaluatorModel: values.evaluatorModel ? undefined : 'Select an evaluator model.',
    model: evaluatesModel && !values.model ? 'Select a model.' : undefined,
    sourceName: evaluatesModel ? undefined : sourceNameError(values.sourceName),
    metrics: metricCount === 0 ? 'Choose at least one metric.' : undefined,
    customMetrics: validateCustomMetrics(values.customMetrics, REQUIRED_VARIABLE),
    datasetS3Uri: datasetUriError(values.datasetS3Uri),
  };
}

function toSource({ sourceType, model, sourceName }: JudgeValues): EvaluationSource {
  return sourceType === 'model'
    ? { type: 'model', modelIdentifier: model?.invocationId ?? '' }
    : { type: 'ownModelResponses', name: sourceName };
}

export function toJudgeInput(values: JudgeValues, roleArn: string): CreateEvaluationJobInput {
  return {
    ...toCommonInput(values, roleArn),
    source: toSource(values),
    datasets: [
      {
        taskType: TASK_TYPE,
        name: datasetNameOf(values.datasetS3Uri),
        s3Uri: values.datasetS3Uri,
        // Bedrock computes a custom metric only when a dataset names it too
        metricNames: [
          ...values.metrics,
          ...values.customMetrics.metrics.map((metric) => metric.name),
        ],
      },
    ],
    evaluatorModelIdentifier: values.evaluatorModel?.invocationId,
    customMetrics: toCustomMetricsInput(values.customMetrics),
  };
}
