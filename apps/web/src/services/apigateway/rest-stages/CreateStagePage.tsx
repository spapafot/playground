import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestStages } from '../apigateway-queries';
import type { RestStage } from '../apigateway-types';
import { useCreateRestStage, useRestDeployments } from './rest-stages-queries';
import type { RestDeployment } from './rest-stages-types';
import { type CreateStageValues, validateCreateStage } from './stage-form-model';

interface CreateStageFormProps {
  apiId: string;
  stages: RestStage[];
  deployments: RestDeployment[];
}

function CreateStageForm({ apiId, stages, deployments }: CreateStageFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const create = useCreateRestStage(apiId);
  const [values, setValues] = useState<CreateStageValues>({
    stageName: '',
    description: '',
    deploymentId: deployments[0]?.id ?? null,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateCreateStage(
    values,
    stages.map((stage) => stage.name),
  );
  const shown = hasSubmitted ? errors : {};
  const options = deployments.map((deployment) => ({
    value: deployment.id,
    label: `${formatDateTime(deployment.createdDate)} (${deployment.id})`,
    description: deployment.description ?? undefined,
  }));

  function change(changes: Partial<CreateStageValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(errors).length > 0 || !values.deploymentId) return;
    const stageName = values.stageName.trim();
    create.mutate(
      {
        stageName,
        deploymentId: values.deploymentId,
        description: values.description.trim(),
        variables: {},
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created stage ${stageName}.` });
          navigate(apigatewayPaths.restStage(apiId, stageName));
        },
        onError: (error) => reportError(error, `Failed to create stage ${stageName}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create stage</Header>}
        actions={
          <FormActions
            submitLabel="Create stage"
            isSubmitting={create.isPending}
            onCancel={() => navigate(apigatewayPaths.restStages(apiId))}
          />
        }
      >
        <Container header={<Header variant="h2">Stage details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Stage name"
              constraintText="Letters, numbers, hyphens and underscores."
              errorText={shown.stageName}
            >
              <Input
                value={values.stageName}
                ariaLabel="Stage name"
                placeholder="dev"
                onChange={({ detail }) => change({ stageName: detail.value })}
              />
            </FormField>
            <FormField
              label="Deployment"
              description="The snapshot of the API that the stage serves."
              errorText={shown.deploymentId}
            >
              <Select
                selectedOption={
                  options.find((option) => option.value === values.deploymentId) ?? null
                }
                options={options}
                ariaLabel="Deployment"
                placeholder="Choose a deployment"
                empty="No deployments. Deploy the API to a new stage first."
                onChange={({ detail }) =>
                  change({ deploymentId: detail.selectedOption.value ?? null })
                }
              />
            </FormField>
            <FormField
              label={
                <>
                  Stage description - <i>optional</i>
                </>
              }
              errorText={shown.description}
            >
              <Textarea
                value={values.description}
                ariaLabel="Stage description"
                onChange={({ detail }) => change({ description: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: a new stage on one of the API's deployments. */
export function CreateStagePage() {
  const { apiId = '' } = useParams();
  const stages = useRestStages(apiId);
  const deployments = useRestDeployments(apiId);
  const error = stages.error ?? deployments.error;

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="deployments"
        onRetry={() => {
          void stages.refetch();
          void deployments.refetch();
        }}
      />
    );
  }
  if (!stages.data || !deployments.data) return <LoadingState text="Loading deployments" />;
  return <CreateStageForm apiId={apiId} stages={stages.data} deployments={deployments.data} />;
}
