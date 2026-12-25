import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { InfoLink } from '../../../../../components/InfoLink';
import { ModelSelectField } from '../../../components/ModelSelectField';
import { hasTextOutput } from '../../../catalog/catalog-format';
import { buildAssessPaths } from '../../build-assess-paths';
import type { EvaluationTaskType } from '../../build-assess-types';
import { TASK_METRICS, TASK_TYPE_OPTIONS } from '../evaluation-options';
import { hasErrors } from '../form/common-form';
import { DetailsContainer, KmsKeyContainer, RoleContainer, S3Field } from '../form/CommonFields';
import { EvaluationForm } from '../form/EvaluationForm';
import { useSubmitEvaluation } from '../form/use-submit-evaluation';
import { MetricRows } from './MetricRows';
import {
  initialProgrammaticValues,
  MAX_DESCRIPTION_LENGTH,
  type ProgrammaticValues,
  toMetricRow,
  toProgrammaticInput,
  validateProgrammaticForm,
} from './programmatic-form';

/** "Automatic: Programmatic": the metrics are computed without an evaluator model. */
export function CreateProgrammaticEvaluationPage() {
  const [values, setValues] = useState(() => initialProgrammaticValues(new Date()));
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSubmitting, errorText } = useSubmitEvaluation();
  const errors = validateProgrammaticForm(values);
  const shown = hasSubmitted ? errors : null;

  function change(changes: Partial<ProgrammaticValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function create(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    void submit({
      serviceRole: values.serviceRole,
      onRoleReady: (serviceRole) => change({ serviceRole }),
      toInput: (roleArn) => toProgrammaticInput(values, roleArn),
    });
  }

  const commonProps = { values, errors: shown, onChange: change };
  return (
    <EvaluationForm
      title="Create automatic evaluation"
      description="Choose a model you want to evaluate, and select the task you want the model to perform. For each task, you can choose metrics to evaluate the model's performance."
      cancelHref={buildAssessPaths.evaluations}
      isSubmitting={isSubmitting}
      errorText={errorText}
      onSubmit={create}
    >
      <DetailsContainer
        {...commonProps}
        title="Model evaluation details"
        maxDescriptionLength={MAX_DESCRIPTION_LENGTH}
      />
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Model selector" />}
            description="Choose the model you want to evaluate."
          >
            Model selector
          </Header>
        }
      >
        <FormField errorText={shown?.model}>
          <ModelSelectField
            value={values.model}
            filterModel={hasTextOutput}
            onChange={(model) => change({ model })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Task type" />}
            description="Choose a Model Evaluation task type to define the model evaluation criteria."
          >
            Task type
          </Header>
        }
      >
        <FormField label="Task type" stretch>
          <Tiles
            columns={2}
            value={values.taskType}
            items={TASK_TYPE_OPTIONS.map((option) => ({ ...option }))}
            onChange={({ detail }) => {
              const taskType = detail.value as EvaluationTaskType;
              // Another task has its own metrics and datasets
              change({ taskType, rows: TASK_METRICS[taskType].map(toMetricRow) });
            }}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Metrics and datasets" />}
            description="Choose the metrics and datasets for evaluating the model's performance."
          >
            Metrics and datasets
          </Header>
        }
      >
        <SpaceBetween size="l">
          {shown?.noMetrics && <Alert type="error">{shown.noMetrics}</Alert>}
          <MetricRows
            taskType={values.taskType}
            rows={values.rows}
            errors={shown?.rows ?? []}
            onChange={(rows) => change({ rows })}
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Evaluation results" />}>
            Evaluation results
          </Header>
        }
      >
        <S3Field
          label="Specify the S3 location"
          description="This is the folder in the S3 bucket where the results of the model evaluation job are stored."
          placeholder="s3://output-dataset-bucket/optional-prefix"
          value={values.outputS3Uri}
          errorText={shown?.outputS3Uri}
          onChange={(outputS3Uri) => change({ outputS3Uri })}
        />
      </Container>
      <KmsKeyContainer {...commonProps} />
      <RoleContainer {...commonProps} />
    </EvaluationForm>
  );
}
