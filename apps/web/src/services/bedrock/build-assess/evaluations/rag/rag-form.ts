import type { ModelSelection } from '../../../components/model-selection';
import {
  DEFAULT_RETRIEVAL_DRAFT,
  type RetrievalDraft,
  type RetrievalErrors,
  toRetrievalSettings,
  validateRetrievalDraft,
} from '../../../components/retrieval-draft';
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

const JOB_NAME_PREFIX = 'rag-evaluation-job-quick-start';
export const MAX_DESCRIPTION_LENGTH = 150;
const TASK_TYPE = 'QuestionAndAnswer';

const RESPONSE_VARIABLES = [
  'prompt',
  'prediction',
  'ground_truth',
  'context',
  'reference_contexts',
] as const;
const RETRIEVAL_VARIABLES = ['prompt', 'ground_truth', 'context', 'reference_contexts'] as const;

export type RagSourceType = 'knowledgeBase' | 'ownRagResponses';

export interface RagValues extends CommonEvaluationValues {
  evaluatorModel: ModelSelection | null;
  sourceType: RagSourceType;
  knowledgeBaseId: string | null;
  sourceName: string;
  retrievalOnly: boolean;
  responseModel: ModelSelection | null;
  retrieval: RetrievalDraft;
  metrics: string[];
  customMetrics: CustomMetricsValues;
  datasetS3Uri: string;
}

export interface RagErrors extends CommonEvaluationErrors {
  evaluatorModel?: string;
  knowledgeBaseId?: string;
  sourceName?: string;
  responseModel?: string;
  retrieval: RetrievalErrors;
  metrics?: string;
  customMetrics: CustomMetricsErrors;
  datasetS3Uri?: string;
}

/** The metrics that the console has checked for an evaluation type. */
export function defaultRagMetrics(retrievalOnly: boolean): string[] {
  return retrievalOnly
    ? ['Builtin.ContextRelevance', 'Builtin.ContextCoverage']
    : ['Builtin.Helpfulness', 'Builtin.Harmfulness'];
}

/** What the instructions of a custom metric can contain. */
export function ragVariables(retrievalOnly: boolean): readonly string[] {
  return retrievalOnly ? RETRIEVAL_VARIABLES : RESPONSE_VARIABLES;
}

export function initialRagValues(now: Date): RagValues {
  return {
    ...initialCommonValues(JOB_NAME_PREFIX, now),
    evaluatorModel: null,
    sourceType: 'knowledgeBase',
    knowledgeBaseId: null,
    sourceName: '',
    retrievalOnly: false,
    responseModel: null,
    retrieval: DEFAULT_RETRIEVAL_DRAFT,
    metrics: defaultRagMetrics(false),
    customMetrics: NO_CUSTOM_METRICS,
    datasetS3Uri: '',
  };
}

export function validateRagForm(values: RagValues): RagErrors {
  const { retrievalOnly, metrics, customMetrics } = values;
  const usesKnowledgeBase = values.sourceType === 'knowledgeBase';
  const needsResponseModel = usesKnowledgeBase && !retrievalOnly;
  const metricCount = metrics.length + customMetrics.metrics.length;
  return {
    ...validateCommonValues(values, MAX_DESCRIPTION_LENGTH),
    evaluatorModel: values.evaluatorModel ? undefined : 'Select an evaluator model.',
    knowledgeBaseId:
      usesKnowledgeBase && !values.knowledgeBaseId ? 'Choose a knowledge base.' : undefined,
    sourceName: usesKnowledgeBase ? undefined : sourceNameError(values.sourceName),
    responseModel:
      needsResponseModel && !values.responseModel
        ? 'Select a response generator model.'
        : undefined,
    retrieval: usesKnowledgeBase ? validateRetrievalDraft(values.retrieval) : {},
    metrics: metricCount === 0 ? 'Choose at least one metric.' : undefined,
    customMetrics: validateCustomMetrics(customMetrics, retrievalOnly ? 'context' : 'prediction'),
    datasetS3Uri: datasetUriError(values.datasetS3Uri),
  };
}

function toSource(values: RagValues): EvaluationSource {
  const { retrievalOnly, responseModel } = values;
  if (values.sourceType === 'ownRagResponses') {
    return { type: 'ownRagResponses', name: values.sourceName, retrievalOnly };
  }
  return {
    type: 'knowledgeBase',
    knowledgeBaseId: values.knowledgeBaseId ?? '',
    responseModelIdentifier: retrievalOnly ? undefined : responseModel?.invocationId,
    retrieval: toRetrievalSettings(values.retrieval),
  };
}

export function toRagInput(values: RagValues, roleArn: string): CreateEvaluationJobInput {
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
