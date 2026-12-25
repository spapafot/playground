import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import { useIntegration, useModifyIntegration } from './connections-queries';
import type { Integration, ModifyIntegrationInput } from './connections-types';
import {
  DataFilterField,
  integrationIdentityErrors,
  IntegrationIdentitySection,
} from './zero-etl/IntegrationFields';

function ModifyIntegrationForm({ openedWith }: { openedWith: Integration }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyIntegration = useModifyIntegration();
  // The integration is read again meanwhile, and a change made elsewhere is not one to undo
  const [integration] = useState(openedWith);
  const [identity, setIdentity] = useState({
    name: integration.name,
    description: integration.description ?? '',
  });
  const [dataFilter, setDataFilter] = useState(integration.dataFilter ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = integrationIdentityErrors(identity);
  const back = () => navigate(rdsPaths.integration(integration.name));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null)) return;
    const input: ModifyIntegrationInput = {};
    if (identity.name !== integration.name) input.newName = identity.name;
    if (identity.description.trim() !== (integration.description ?? '')) {
      input.description = identity.description.trim();
    }
    if (dataFilter.trim() !== (integration.dataFilter ?? '')) input.dataFilter = dataFilter.trim();
    if (Object.keys(input).length === 0) {
      back();
      return;
    }
    modifyIntegration.mutate(
      { name: integration.name, input },
      {
        onSuccess: (modified) => {
          notify({
            type: 'success',
            content: `Successfully modified zero-ETL integration ${modified.name}.`,
          });
          navigate(rdsPaths.integration(modified.name));
        },
        onError: (error) =>
          reportError(error, `Failed to modify zero-ETL integration ${integration.name}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Modify zero-ETL integration</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={modifyIntegration.isPending}
            onCancel={back}
          />
        }
      >
        <SpaceBetween size="l">
          <IntegrationIdentitySection
            values={identity}
            onChange={(changes) => setIdentity((current) => ({ ...current, ...changes }))}
            errors={hasSubmitted ? errors : null}
          />
          <Container header={<Header variant="h2">Source</Header>}>
            <DataFilterField value={dataFilter} onChange={setDataFilter} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Modify zero-ETL integration (built without a capture; ModifyIntegration from 1.0.553). */
export function EditIntegrationPage() {
  const { id: name = '' } = useParams();
  const integration = useIntegration(name);

  if (isNotFound(integration.error)) {
    return (
      <NotFoundState
        title="Integration not found"
        message={`The zero-ETL integration ${name} doesn't exist or was deleted.`}
        backHref={rdsPaths.zeroEtl}
        backText="Go to zero-ETL integrations"
      />
    );
  }
  const openedWith = freshData(integration);
  if (integration.error && !openedWith) {
    return (
      <ResourceErrorAlert
        error={integration.error}
        resourceLabel="integration"
        onRetry={() => void integration.refetch()}
      />
    );
  }
  if (!openedWith) return <LoadingState text="Loading integration" />;
  return <ModifyIntegrationForm openedWith={openedWith} />;
}
