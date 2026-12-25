import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { errorsOfChanges } from '../../../utils/edited-form';
import { rdsPaths } from '../rds-paths';
import { connectionsKeys, useIntegration, useModifyIntegration } from './connections-queries';
import type { Integration, ModifyIntegrationInput } from './connections-types';
import {
  DataFilterField,
  integrationIdentityErrors,
  IntegrationIdentitySection,
} from './zero-etl/IntegrationFields';

const NO_ERRORS = { name: null, description: null };

function toValues({ name, description, dataFilter }: Integration) {
  return { name, description: description ?? '', dataFilter: dataFilter ?? '' };
}

function describeIntegration(values: ReturnType<typeof toValues>) {
  return {
    'Integration name': values.name,
    Description: values.description,
    'Data filtering options': values.dataFilter,
  };
}

function ModifyIntegrationForm({ openedWith }: { openedWith: Integration }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyIntegration = useModifyIntegration();
  const {
    state: integration,
    opened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(connectionsKeys.integration(openedWith.name), openedWith, toValues, {
    describe: describeIntegration,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // A stored name or description that the form would refuse must not block another change
  const errors = {
    ...NO_ERRORS,
    ...errorsOfChanges(integrationIdentityErrors(values), values, opened),
  };
  const back = () => navigate(rdsPaths.integration(integration.name));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null)) return;
    const input: ModifyIntegrationInput = {};
    if (values.name !== opened.name) input.newName = values.name;
    if (values.description.trim() !== opened.description) {
      input.description = values.description.trim();
    }
    if (values.dataFilter.trim() !== opened.dataFilter) {
      input.dataFilter = values.dataFilter.trim();
      input.loaded = { dataFilter: integration.dataFilter };
    }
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
        onError: (error) => {
          if (reloadAfter(error)) return;
          reportError(error, `Failed to modify zero-ETL integration ${integration.name}`);
        },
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
            values={values}
            onChange={change}
            errors={hasSubmitted ? errors : null}
          />
          <Container header={<Header variant="h2">Source</Header>}>
            <DataFilterField
              value={values.dataFilter}
              onChange={(dataFilter) => change({ dataFilter })}
            />
          </Container>
          {hasChanged && <ChangedFieldsAlert setting="The integration" replaced={replaced} />}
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
