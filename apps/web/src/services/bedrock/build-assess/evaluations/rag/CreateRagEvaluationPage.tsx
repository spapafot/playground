import FormField from '@cloudscape-design/components/form-field';

import { hasTextOutput } from '../../../catalog/catalog-format';
import { ModelSelectField } from '../../../components/ModelSelectField';
import { buildAssessPaths } from '../../build-assess-paths';
import { RAG_RESPONSE_METRIC_GROUPS, RAG_RETRIEVAL_METRIC_GROUPS } from '../evaluation-options';
import { DetailsContainer, KmsKeyContainer, RoleContainer } from '../form/CommonFields';
import { CustomMetricsContainer } from '../form/CustomMetricsContainer';
import { DatasetsContainer, type DatasetsTexts } from '../form/DatasetsContainer';
import { JobForm } from '../../../components/JobForm';
import { MetricsContainer } from '../form/MetricsContainer';
import { useEvaluationForm } from '../form/use-evaluation-form';
import {
  initialRagValues,
  MAX_DESCRIPTION_LENGTH,
  ragVariables,
  toRagInput,
  validateRagForm,
} from './rag-form';
import { RagSourceContainer } from './RagSourceContainer';

const DATASETS_TEXTS: DatasetsTexts = {
  title: 'Dataset and evaluation results S3 location',
  dataset: {
    label: 'Dataset for evaluation',
    description:
      'Choose a file in S3 that adheres to the requirements. Please check that all conversations meet the requirements. The first conversation is used to check for any errors.',
    placeholder: 's3://input-dataset-bucket/optional-prefix/input.jsonl',
  },
  results: {
    label: 'Results for evaluation',
    description: 'Specify a S3 location to store the results of the evaluation.',
    placeholder: 's3://output-dataset-bucket/optional-prefix/',
  },
};

/** The create form of the RAG tab: an evaluator model scores a knowledge base. */
export function CreateRagEvaluationPage() {
  const { values, errors, change, create, isSubmitting, errorText } = useEvaluationForm({
    initialValues: initialRagValues,
    validate: validateRagForm,
    toInput: toRagInput,
  });
  const commonProps = { values, errors, onChange: change };
  return (
    <JobForm
      submitLabel="Create"
      title="Create automatic evaluation: RAG"
      description="Choose a RAG system, select metrics, and relevant datasets to assess its performance."
      cancelHref={buildAssessPaths.evaluationsTab('rag')}
      isSubmitting={isSubmitting}
      errorText={errorText}
      onSubmit={create}
    >
      <DetailsContainer
        {...commonProps}
        title="Evaluation details"
        maxDescriptionLength={MAX_DESCRIPTION_LENGTH}
      >
        <FormField
          label="Evaluator model"
          description="Choose a model to compute evaluation metrics."
          errorText={errors?.evaluatorModel}
        >
          <ModelSelectField
            purpose="Evaluator model"
            value={values.evaluatorModel}
            filterModel={hasTextOutput}
            onChange={(evaluatorModel) => change({ evaluatorModel })}
          />
        </FormField>
      </DetailsContainer>
      <RagSourceContainer {...commonProps} />
      <MetricsContainer
        groups={values.retrievalOnly ? RAG_RETRIEVAL_METRIC_GROUPS : RAG_RESPONSE_METRIC_GROUPS}
        description="Select metrics to evaluate and assess performance. Different metrics have different cost implications."
        selected={values.metrics}
        errorText={errors?.metrics}
        onChange={(metrics) => change({ metrics })}
      />
      <CustomMetricsContainer
        values={values.customMetrics}
        errors={errors?.customMetrics}
        variables={ragVariables(values.retrievalOnly)}
        onChange={(customMetrics) => change({ customMetrics })}
      />
      <DatasetsContainer
        texts={DATASETS_TEXTS}
        datasetS3Uri={values.datasetS3Uri}
        outputS3Uri={values.outputS3Uri}
        errors={errors}
        onChange={change}
      />
      <KmsKeyContainer {...commonProps} />
      <RoleContainer {...commonProps} />
    </JobForm>
  );
}
