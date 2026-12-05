import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ModelSelectField } from '../../components/ModelSelectField';
import { S3LocationField } from '../../components/S3LocationField';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { inferencePaths } from '../inference-paths';
import { useCreateBatchInferenceJob } from '../inference-queries';
import type { ModelInvocationType } from '../inference-types';
import {
  type BatchJobFormValues,
  hasBatchJobFormErrors,
  INPUT_CONSTRAINT,
  JOB_NAME_CONSTRAINT,
  parseTimeout,
  TIMEOUT_CONSTRAINT,
  validateBatchJobForm,
} from './batch-job-form';

const S3_PLACEHOLDER = 's3://bucket/path-to-your-data/';
const ROLE_NAME_PREFIX = 'AmazonBedrockExecutionRoleForBatchInference';

function initialValues(roleName: string): BatchJobFormValues {
  return {
    jobName: '',
    model: null,
    invocationType: 'InvokeModel',
    timeoutHours: '',
    inputS3Uri: '',
    outputS3Uri: '',
    serviceRole: { mode: 'new', roleName },
  };
}

export function CreateBatchInferenceJobPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createJob = useCreateBatchInferenceJob();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<BatchJobFormValues>(() => initialValues(defaultRoleName));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateBatchJobForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<BatchJobFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBatchJobFormErrors(errors) || !values.model) return;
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
    createJob.mutate(
      {
        jobName: values.jobName,
        modelId: values.model.invocationId,
        invocationType: values.invocationType,
        inputS3Uri: values.inputS3Uri,
        outputS3Uri: values.outputS3Uri,
        roleArn,
        timeoutHours: parseTimeout(values.timeoutHours),
      },
      {
        onSuccess: (job) => {
          notify({ type: 'success', content: `Batch inference job ${job.name} created.` });
          navigate(inferencePaths.batchJob(job.id));
        },
        onError: (error) => reportError(error, 'Failed to create batch inference job'),
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create batch inference job" />}
            description="Select a model for batch inference and submit your data locations."
          >
            Create batch inference job
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create batch inference job"
            isSubmitting={isCreatingRole || createJob.isPending}
            onCancel={() => navigate(inferencePaths.batchJobs)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Job details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Job name"
                description="Enter a name to identify the batch inference job."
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
              <FormField
                label="Model"
                description="Choose a model to use for the batch inference job."
                errorText={shownErrors?.model ?? undefined}
              >
                {/* The emulator refuses a system inference profile as the job's model */}
                <ModelSelectField
                  value={values.model}
                  onChange={(model) => change({ model })}
                  includeInferenceProfiles={false}
                />
              </FormField>
              <FormField
                label="Invocation type"
                description="Select the API type for your batch inference job."
              >
                <RadioGroup
                  value={values.invocationType}
                  onChange={({ detail }) =>
                    change({ invocationType: detail.value as ModelInvocationType })
                  }
                  items={[
                    {
                      value: 'InvokeModel',
                      label: 'InvokeModel',
                      description:
                        'Use the InvokeModel API for batch inference with model-specific request formats.',
                    },
                    {
                      value: 'Converse',
                      label: 'Converse',
                      description:
                        'Use the Converse API for batch inference with a unified message format across all models.',
                    },
                  ]}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Timeout - <i>optional</i>
                  </>
                }
                constraintText={TIMEOUT_CONSTRAINT}
                errorText={shownErrors?.timeoutHours ?? undefined}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={values.timeoutHours}
                  placeholder="168"
                  ariaLabel="Timeout in hours"
                  invalid={Boolean(shownErrors?.timeoutHours)}
                  onChange={({ detail }) => change({ timeoutHours: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Input data" />}
                description="Choose a file or folder in the S3 location. For a successful job run, ensure that the files fulfill the required dataset format and file size limits"
              >
                Input data
              </Header>
            }
          >
            <FormField
              label="S3 location"
              constraintText={INPUT_CONSTRAINT}
              errorText={shownErrors?.inputS3Uri ?? undefined}
            >
              <S3LocationField
                value={values.inputS3Uri}
                onChange={(inputS3Uri) => change({ inputS3Uri })}
                ariaLabel="Input data S3 location"
                placeholder={S3_PLACEHOLDER}
                invalid={Boolean(shownErrors?.inputS3Uri)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Output data" />}
                description="Choose an S3 location in which to store the batch inference output files."
              >
                Output data
              </Header>
            }
          >
            <FormField label="S3 location" errorText={shownErrors?.outputS3Uri ?? undefined}>
              <S3LocationField
                value={values.outputS3Uri}
                onChange={(outputS3Uri) => change({ outputS3Uri })}
                ariaLabel="Output data S3 location"
                placeholder={S3_PLACEHOLDER}
                invalid={Boolean(shownErrors?.outputS3Uri)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="To access other AWS services and resources your batch inference job needs an IAM role. Choose a role with the right permissions for your batch inference job."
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
