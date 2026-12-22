import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { FoundationModel } from '../../bedrock-types';
import { ModelSelectField } from '../../components/ModelSelectField';
import { S3LocationField } from '../../components/S3LocationField';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { BUILT_IN_DATASETS, metricOptionsFor, TASK_TYPE_OPTIONS } from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { useCreateEvaluationJob } from '../build-assess-queries';
import type { EvaluationTaskType } from '../build-assess-types';
import {
  DATASET_NAME_CONSTRAINT,
  type DatasetSource,
  type EvaluationFormValues,
  hasEvaluationFormErrors,
  initialEvaluationValues,
  JOB_NAME_CONSTRAINT,
  toEvaluationJobInput,
  validateEvaluationForm,
  withTaskType,
} from './evaluation-form';

const ROLE_NAME_PREFIX = 'AmazonBedrockExecutionRoleForEvaluation';

/** Evaluations score text responses. */
function producesText(model: FoundationModel): boolean {
  return model.outputModalities.includes('TEXT');
}

/** Built without a capture: an automatic (programmatic) model evaluation. */
export function CreateEvaluationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createJob = useCreateEvaluationJob();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<EvaluationFormValues>(() =>
    initialEvaluationValues(defaultRoleName),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateEvaluationForm(values);
  const shown = hasSubmitted ? errors : null;
  const datasets = BUILT_IN_DATASETS[values.taskType];
  const chosenDataset = datasets.find((dataset) => dataset.value === values.builtInDataset);

  function change(changes: Partial<EvaluationFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function toggleMetric(metric: string, checked: boolean): void {
    const metrics = metricOptionsFor(values.taskType).map((option) => option.value);
    const chosen = new Set(values.metricNames);
    if (checked) chosen.add(metric);
    else chosen.delete(metric);
    change({ metricNames: metrics.filter((candidate) => chosen.has(candidate)) });
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasEvaluationFormErrors(errors)) return;
    let roleArn: string;
    setIsCreatingRole(true);
    try {
      // The emulator refuses a role that does not exist, so a new role is created first
      roleArn = await resolveServiceRoleArn(values.serviceRole);
      // A retry after a failed create reuses the role instead of creating it again
      if (values.serviceRole.mode === 'new') change({ serviceRole: { mode: 'existing', roleArn } });
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsCreatingRole(false);
    }
    createJob.mutate(toEvaluationJobInput(values, roleArn), {
      onSuccess: (job) => {
        notify({ type: 'success', content: `Evaluation job ${job.name} created.` });
        navigate(buildAssessPaths.evaluation(job.arn));
      },
      onError: (error) => reportError(error, 'Failed to create evaluation job'),
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create automatic evaluation" />}
            description="Evaluate a model with built-in metrics on a built-in or your own prompt dataset."
          >
            Create automatic evaluation
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={isCreatingRole || createJob.isPending}
            onCancel={() => navigate(buildAssessPaths.evaluations)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Evaluation details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Evaluation name"
                constraintText={JOB_NAME_CONSTRAINT}
                errorText={shown?.jobName ?? undefined}
              >
                <Input
                  value={values.jobName}
                  placeholder="Enter an evaluation name"
                  invalid={Boolean(shown?.jobName)}
                  onChange={({ detail }) => change({ jobName: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 200 characters."
                errorText={shown?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  ariaLabel="Description"
                  placeholder="Enter a description"
                  invalid={Boolean(shown?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Model</Header>}>
            <FormField
              label="Model"
              description="Choose the model to evaluate."
              errorText={shown?.model ?? undefined}
            >
              <ModelSelectField
                value={values.model}
                onChange={(model) => change({ model })}
                filterModel={producesText}
                includeInferenceProfiles={false}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Task type</Header>}>
            <FormField label="Task type" description="The task the model performs on each prompt.">
              <Select
                ariaLabel="Task type"
                selectedOption={
                  TASK_TYPE_OPTIONS.find((option) => option.value === values.taskType) ?? null
                }
                onChange={({ detail }) =>
                  setValues((current) =>
                    withTaskType(current, detail.selectedOption.value as EvaluationTaskType),
                  )
                }
                options={TASK_TYPE_OPTIONS.map((option) => ({ ...option }))}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Metrics and datasets</Header>}>
            <SpaceBetween size="l">
              <FormField label="Metrics" errorText={shown?.metricNames ?? undefined}>
                <SpaceBetween size="xxs">
                  {metricOptionsFor(values.taskType).map((option) => (
                    <Checkbox
                      key={option.value}
                      checked={values.metricNames.includes(option.value)}
                      onChange={({ detail }) => toggleMetric(option.value, detail.checked)}
                    >
                      {option.label}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
              <FormField label="Prompt dataset">
                <RadioGroup
                  ariaLabel="Prompt dataset"
                  value={values.datasetSource}
                  onChange={({ detail }) =>
                    change({ datasetSource: detail.value as DatasetSource })
                  }
                  items={[
                    { value: 'builtin', label: 'Use a built-in dataset' },
                    { value: 'custom', label: 'Use your own prompt dataset' },
                  ]}
                />
              </FormField>
              {values.datasetSource === 'builtin' ? (
                <FormField label="Built-in dataset">
                  <Select
                    ariaLabel="Built-in dataset"
                    selectedOption={chosenDataset ? { ...chosenDataset } : null}
                    onChange={({ detail }) =>
                      change({ builtInDataset: detail.selectedOption.value ?? '' })
                    }
                    options={datasets.map((dataset) => ({ ...dataset }))}
                  />
                </FormField>
              ) : (
                <SpaceBetween size="l">
                  <FormField
                    label="Dataset name"
                    constraintText={DATASET_NAME_CONSTRAINT}
                    errorText={shown?.customDatasetName ?? undefined}
                  >
                    <Input
                      value={values.customDatasetName}
                      placeholder="Enter a dataset name"
                      invalid={Boolean(shown?.customDatasetName)}
                      onChange={({ detail }) => change({ customDatasetName: detail.value })}
                    />
                  </FormField>
                  <FormField
                    label="S3 URI for your prompt dataset"
                    constraintText="A .jsonl file with one prompt per line."
                    errorText={shown?.customDatasetS3Uri ?? undefined}
                  >
                    <S3LocationField
                      value={values.customDatasetS3Uri}
                      onChange={(customDatasetS3Uri) => change({ customDatasetS3Uri })}
                      ariaLabel="S3 URI for your prompt dataset"
                      placeholder="s3://bucket/prompts.jsonl"
                      invalid={Boolean(shown?.customDatasetS3Uri)}
                    />
                  </FormField>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Evaluation results</Header>}>
            <FormField
              label="S3 URI for evaluation results"
              description="The evaluation writes its results under this location."
              errorText={shown?.outputS3Uri ?? undefined}
            >
              <S3LocationField
                value={values.outputS3Uri}
                onChange={(outputS3Uri) => change({ outputS3Uri })}
                ariaLabel="S3 URI for evaluation results"
                placeholder="s3://bucket/results/"
                invalid={Boolean(shown?.outputS3Uri)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The evaluation job needs an IAM role to read the dataset and write the results."
              >
                Permissions
              </Header>
            }
          >
            <ServiceRoleField
              value={values.serviceRole}
              onChange={(serviceRole) => change({ serviceRole })}
              defaultRoleName={defaultRoleName}
              errorText={shown?.serviceRole}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
