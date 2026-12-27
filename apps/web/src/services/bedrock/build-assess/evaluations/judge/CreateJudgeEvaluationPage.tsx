import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../../../config';
import { hasTextOutput } from '../../../catalog/catalog-format';
import { ModelSelectField } from '../../../components/ModelSelectField';
import { buildAssessPaths } from '../../build-assess-paths';
import { JUDGE_METRIC_GROUPS } from '../evaluation-options';
import { DetailsContainer, KmsKeyContainer, RoleContainer } from '../form/CommonFields';
import { CustomMetricsContainer } from '../form/CustomMetricsContainer';
import { DatasetsContainer, type DatasetsTexts } from '../form/DatasetsContainer';
import { JobForm } from '../../../components/JobForm';
import { MetricsContainer } from '../form/MetricsContainer';
import { useEvaluationForm } from '../form/use-evaluation-form';
import {
  initialJudgeValues,
  JUDGE_VARIABLES,
  type JudgeErrors,
  type JudgeSourceType,
  type JudgeValues,
  MAX_DESCRIPTION_LENGTH,
  toJudgeInput,
  validateJudgeForm,
} from './judge-form';

const DATASETS_TEXTS: DatasetsTexts = {
  title: 'Datasets',
  infoTopic: 'Datasets',
  description: (
    <>
      Choose input and output S3 locations. Buckets must be in your current AWS region, which is{' '}
      <b>{DEFAULT_REGION}</b>.
    </>
  ),
  dataset: {
    label: 'Choose a prompt dataset',
    description: 'This is the location in S3 where your prompt dataset is stored.',
    placeholder: 's3://input-dataset-bucket/optional-prefix/resource.jsonl',
  },
  results: {
    label: 'Evaluation results',
    description:
      'This is the folder in the S3 bucket where the results of the model evaluation job are stored.',
    placeholder: 's3://output-result-bucket/output-folder/',
  },
};

interface InferenceSourceContainerProps {
  values: JudgeValues;
  errors: JudgeErrors | null;
  onChange: (changes: Partial<JudgeValues>) => void;
}

function InferenceSourceContainer({ values, errors, onChange }: InferenceSourceContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Inference source" />}>
          Inference source
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Select source"
          description="Select Bedrock models or provide custom pre-generated inference with dataset."
        >
          <Tiles
            columns={2}
            value={values.sourceType}
            items={[
              {
                value: 'model',
                label: 'Bedrock models',
                description: 'Select models provided by the Bedrock service.',
              },
              {
                value: 'ownModelResponses',
                label: 'Bring your own inference responses',
                description:
                  'With Bring your own inference responses, you provide both the input prompt and the generated response in your input JSONL file.',
              },
            ]}
            onChange={({ detail }) => onChange({ sourceType: detail.value as JudgeSourceType })}
          />
        </FormField>
        {values.sourceType === 'model' ? (
          <FormField
            label="Select model"
            description="Choose the model you want to evaluate."
            errorText={errors?.model}
          >
            <ModelSelectField
              purpose="Model to evaluate"
              value={values.model}
              filterModel={hasTextOutput}
              onChange={(model) => onChange({ model })}
            />
          </FormField>
        ) : (
          <FormField
            label="Source name"
            description="The name must match the modelIdentifier in your prompt dataset."
            constraintText="The name can have up to 256 characters, no spaces. Valid characters are A-Z, a-z, 0-9, - (hyphen), _ (underscore) and . (period)."
            errorText={errors?.sourceName}
          >
            <Input
              value={values.sourceName}
              onChange={({ detail }) => onChange({ sourceName: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** "Automatic: LLM as a judge": an evaluator model scores the responses. */
export function CreateJudgeEvaluationPage() {
  const { values, errors, change, create, isSubmitting, errorText } = useEvaluationForm({
    initialValues: initialJudgeValues,
    validate: validateJudgeForm,
    toInput: toJudgeInput,
  });
  const commonProps = { values, errors, onChange: change };
  return (
    <JobForm
      submitLabel="Create"
      title="Create automatic evaluation"
      infoTopic="Create automatic evaluation"
      description="Choose the models for your evaluation job. The Generator model is the model that performs inference on the prompt dataset you provide. The Evaluation model is the model that will assess the responses to the prompt based on the metrics you select."
      cancelHref={buildAssessPaths.evaluations}
      isSubmitting={isSubmitting}
      errorText={errorText}
      onSubmit={create}
    >
      <DetailsContainer
        {...commonProps}
        title="Model evaluation details"
        maxDescriptionLength={MAX_DESCRIPTION_LENGTH}
      >
        <FormField
          label="Evaluator model"
          description="Choose a model for automatic evaluation that generates evaluation metrics."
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
      <InferenceSourceContainer {...commonProps} />
      <MetricsContainer
        hasGroupCheckboxes
        groups={JUDGE_METRIC_GROUPS}
        description="Select metrics for evaluation. Different metrics have different cost implications."
        selected={values.metrics}
        errorText={errors?.metrics}
        onChange={(metrics) => change({ metrics })}
      />
      <CustomMetricsContainer
        values={values.customMetrics}
        errors={errors?.customMetrics}
        variables={JUDGE_VARIABLES}
        onChange={(customMetrics) => change({ customMetrics })}
      />
      <DatasetsContainer
        texts={DATASETS_TEXTS}
        datasetS3Uri={values.datasetS3Uri}
        outputS3Uri={values.outputS3Uri}
        errors={errors}
        onChange={change}
      />
      <RoleContainer {...commonProps} />
      <KmsKeyContainer {...commonProps} />
    </JobForm>
  );
}
