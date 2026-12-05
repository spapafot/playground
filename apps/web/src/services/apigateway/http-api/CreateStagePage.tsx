import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateHttpStageName } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useCreateHttpStage } from '../apigateway-queries';

/** Built without a capture, from console conventions. */
export function CreateStagePage() {
  const apiId = useParams().apiId ?? '';
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createStage = useCreateHttpStage(apiId);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [autoDeploy, setAutoDeploy] = useState(false);
  const [showsErrors, setShowsErrors] = useState(false);
  const nameError = showsErrors ? validateHttpStageName(name) : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowsErrors(true);
    if (validateHttpStageName(name)) return;
    const stageName = name.trim();
    createStage.mutate(
      { name: stageName, autoDeploy, description: description.trim() || undefined },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created stage ${stageName}.` });
          navigate(apigatewayPaths.httpStages(apiId));
        },
        onError: (error) => reportError(error, `Failed to create stage ${stageName}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Create stage</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={createStage.isPending}
            onCancel={() => navigate(apigatewayPaths.httpStages(apiId))}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Stage details" />}>
              Stage details
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FormField
              label="Name"
              errorText={nameError}
              constraintText="Use alphanumeric characters, hyphens and underscores, or $default."
            >
              <Input
                value={name}
                placeholder="dev"
                ariaLabel="Name"
                onChange={({ detail }) => setName(detail.value)}
              />
            </FormField>
            <FormField
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
            >
              <Textarea
                value={description}
                ariaLabel="Description"
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
            <FormField
              label="Auto-deploy"
              description="Automatically deploy changes to the API to this stage. Without it, use Deploy on the Stages page."
            >
              <Toggle checked={autoDeploy} onChange={({ detail }) => setAutoDeploy(detail.checked)}>
                Enable automatic deployment
              </Toggle>
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
