import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ModelSelectField } from '../../components/ModelSelectField';
import { S3LocationField } from '../../components/S3LocationField';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { customizationPaths } from '../customization-paths';
import { useCreateFineTuningJob } from '../customization-queries';
import {
  type FineTuningFormValues,
  hasFineTuningFormErrors,
  JOB_NAME_CONSTRAINT,
  MODEL_NAME_CONSTRAINT,
  supportsFineTuning,
  toCreateFineTuningJobInput,
  validateFineTuningForm,
} from './fine-tuning-form';

const ROLE_NAME_PREFIX = 'AmazonBedrockExecutionRoleForCustomization';
const TITLE = 'Create fine-tuning job';

function optionalLabel(text: string): ReactNode {
  return (
    <>
      {text} - <i>optional</i>
    </>
  );
}

function initialValues(roleName: string): FineTuningFormValues {
  return {
    model: null,
    customModelName: '',
    jobName: '',
    trainingDataS3Uri: '',
    validationDataS3Uri: '',
    epochCount: '',
    batchSize: '',
    learningRate: '',
    outputDataS3Uri: '',
    serviceRole: { mode: 'new', roleName },
  };
}

/**
 * Built without a capture (the console's fine-tune form was not opened). Fine-tuning is the only
 * customization Playground offers: see docs/screens/bedrock-customization.md "Left out".
 */
export function CreateFineTuningJobPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createJob = useCreateFineTuningJob();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<FineTuningFormValues>(() => initialValues(defaultRoleName));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateFineTuningForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<FineTuningFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasFineTuningFormErrors(errors) || !values.model) return;
    const model = values.model;
    let roleArn: string;
    setIsCreatingRole(true);
    try {
      // The emulator refuses a role that does not exist, so a new role is created first
      roleArn = await resolveServiceRoleArn(values.serviceRole);
      // A failed create must not create the same role again on the next try
      change({ serviceRole: { mode: 'existing', roleArn } });
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsCreatingRole(false);
    }
    createJob.mutate(toCreateFineTuningJobInput(values, model, roleArn), {
      onSuccess: (job) => {
        notify({ type: 'success', content: `Fine-tuning job ${job.name} created.` });
        navigate(customizationPaths.job(job.arn));
      },
      onError: (error) => reportError(error, 'Failed to create fine-tuning job'),
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic={TITLE} />}
            description="Customize a model with your own labeled data to improve its performance on specific tasks."
          >
            {TITLE}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={TITLE}
            isSubmitting={isCreatingRole || createJob.isPending}
            onCancel={() => navigate(customizationPaths.customModels('jobs'))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Model details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Source model"
                description="Choose the model to fine-tune. Only models that support fine-tuning are listed."
                errorText={shownErrors?.model ?? undefined}
              >
                <ModelSelectField
                  value={values.model}
                  onChange={(model) => change({ model })}
                  filterModel={supportsFineTuning}
                  includeInferenceProfiles={false}
                />
              </FormField>
              <FormField
                label="Fine-tuned model name"
                constraintText={MODEL_NAME_CONSTRAINT}
                errorText={shownErrors?.customModelName ?? undefined}
              >
                <Input
                  value={values.customModelName}
                  placeholder="Enter a model name"
                  invalid={Boolean(shownErrors?.customModelName)}
                  onChange={({ detail }) => change({ customModelName: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Job configuration</Header>}>
            <FormField
              label="Job name"
              constraintText={JOB_NAME_CONSTRAINT}
              errorText={shownErrors?.jobName ?? undefined}
            >
              <Input
                value={values.jobName}
                placeholder="Enter a job name"
                invalid={Boolean(shownErrors?.jobName)}
                onChange={({ detail }) => change({ jobName: detail.value })}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Choose the S3 locations of the labeled data in JSON Lines format."
              >
                Input data
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Training data"
                errorText={shownErrors?.trainingDataS3Uri ?? undefined}
              >
                <S3LocationField
                  value={values.trainingDataS3Uri}
                  onChange={(trainingDataS3Uri) => change({ trainingDataS3Uri })}
                  ariaLabel="Training data S3 location"
                  placeholder="s3://bucket/path-to-training-data.jsonl"
                  invalid={Boolean(shownErrors?.trainingDataS3Uri)}
                />
              </FormField>
              <FormField
                label={optionalLabel('Validation data')}
                errorText={shownErrors?.validationDataS3Uri ?? undefined}
              >
                <S3LocationField
                  value={values.validationDataS3Uri}
                  onChange={(validationDataS3Uri) => change({ validationDataS3Uri })}
                  ariaLabel="Validation data S3 location"
                  placeholder="s3://bucket/path-to-validation-data.jsonl"
                  invalid={Boolean(shownErrors?.validationDataS3Uri)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" description="Leave a field empty to use the model's default.">
                Hyperparameters
              </Header>
            }
          >
            <ColumnLayout columns={3}>
              <FormField
                label={optionalLabel('Epochs')}
                errorText={shownErrors?.epochCount ?? undefined}
              >
                <Input
                  value={values.epochCount}
                  inputMode="numeric"
                  ariaLabel="Epochs"
                  invalid={Boolean(shownErrors?.epochCount)}
                  onChange={({ detail }) => change({ epochCount: detail.value })}
                />
              </FormField>
              <FormField
                label={optionalLabel('Batch size')}
                errorText={shownErrors?.batchSize ?? undefined}
              >
                <Input
                  value={values.batchSize}
                  inputMode="numeric"
                  ariaLabel="Batch size"
                  invalid={Boolean(shownErrors?.batchSize)}
                  onChange={({ detail }) => change({ batchSize: detail.value })}
                />
              </FormField>
              <FormField
                label={optionalLabel('Learning rate')}
                errorText={shownErrors?.learningRate ?? undefined}
              >
                <Input
                  value={values.learningRate}
                  inputMode="decimal"
                  ariaLabel="Learning rate"
                  placeholder="0.00001"
                  invalid={Boolean(shownErrors?.learningRate)}
                  onChange={({ detail }) => change({ learningRate: detail.value })}
                />
              </FormField>
            </ColumnLayout>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Choose an S3 location in which to store the output of the job."
              >
                Output data
              </Header>
            }
          >
            <FormField label="S3 location" errorText={shownErrors?.outputDataS3Uri ?? undefined}>
              <S3LocationField
                value={values.outputDataS3Uri}
                onChange={(outputDataS3Uri) => change({ outputDataS3Uri })}
                ariaLabel="Output data S3 location"
                invalid={Boolean(shownErrors?.outputDataS3Uri)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="To access your data in S3, the job needs an IAM role that Amazon Bedrock can assume."
              >
                Service access
              </Header>
            }
          >
            <ServiceRoleField
              value={values.serviceRole}
              onChange={(serviceRole) => change({ serviceRole })}
              defaultRoleName={defaultRoleName}
              errorText={shownErrors?.serviceRole}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
