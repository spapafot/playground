import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { DataSourceFields } from './DataSourceFields';
import { defaultDataSourceName, locationOf, validateDescription } from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useCreateDataSource, useDataSources, useKnowledgeBase } from './knowledge-bases-queries';
import type { KnowledgeBase } from './knowledge-bases-types';
import { isMissingResource } from '../bedrock-errors';
import { hasErrors } from '../components/form-errors';
import { refusedLocation, refusedLocationError } from '../components/refused-location';
import {
  type DataSourceDraft,
  initialDataSource,
  toVectorDataSourceInput,
  validateDataSource,
} from './vector/data-source-form';
import { DataSourceTypeField } from './vector/DataSourceTypeField';
import { VectorDataSourceFields } from './vector/VectorDataSourceFields';

function AddDataSourceForm({
  knowledgeBase,
  takenNames,
}: {
  knowledgeBase: KnowledgeBase;
  takenNames: string[];
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createDataSource = useCreateDataSource();
  const [draft, setDraft] = useState(() =>
    initialDataSource(defaultDataSourceName(knowledgeBase.name, takenNames)),
  );
  // Only the form of a managed Knowledge Base has it
  const [description, setDescription] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateDataSource(draft);
  const descriptionError = validateDescription(description);
  const sentInput = createDataSource.variables?.input;
  const refused = refusedLocation(createDataSource.error, sentInput && locationOf(sentInput));
  const shown = hasSubmitted
    ? { ...errors, s3Uri: errors.s3Uri ?? refusedLocationError(refused, draft.s3Uri) }
    : null;
  // A managed Knowledge Base parses and chunks on its own
  const isManaged = knowledgeBase.type === 'MANAGED';
  const detailsPath = knowledgeBasesPaths.knowledgeBase(knowledgeBase.id);

  function change(changes: Partial<DataSourceDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors) || descriptionError) return;
    createDataSource.mutate(
      {
        knowledgeBaseId: knowledgeBase.id,
        input: isManaged
          ? {
              type: 'S3',
              name: draft.name,
              description: description || undefined,
              s3Uri: draft.s3Uri,
            }
          : toVectorDataSourceInput(draft),
      },
      {
        onSuccess: (dataSource) => {
          notify({ type: 'success', content: `Data source ${dataSource.name} added.` });
          navigate(detailsPath);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add data source</Header>}
        errorText={refused ? undefined : createDataSource.error?.message}
        actions={
          <FormActions
            submitLabel="Add data source"
            isSubmitting={createDataSource.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        {isManaged ? (
          <DataSourceFields
            name={draft.name}
            onNameChange={(name) => change({ name })}
            s3Uri={draft.s3Uri}
            onS3UriChange={(s3Uri) => change({ s3Uri })}
            description={description}
            onDescriptionChange={setDescription}
            nameError={shown?.name ?? null}
            s3UriError={shown?.s3Uri ?? null}
            descriptionError={hasSubmitted ? descriptionError : null}
          />
        ) : (
          <SpaceBetween size="l">
            <DataSourceTypeField value={draft.type} onChange={(type) => change({ type })} />
            <VectorDataSourceFields value={draft} errors={shown} onChange={change} />
          </SpaceBetween>
        )}
      </Form>
    </form>
  );
}

/** Add data source, built without a capture from the create form's "Data source" container. */
export function AddDataSourcePage() {
  const { knowledgeBaseId = '' } = useParams();
  const { data: knowledgeBase, error, isPending, refetch } = useKnowledgeBase(knowledgeBaseId);
  const dataSources = useDataSources(knowledgeBaseId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Knowledge Base not found"
        message={`No Knowledge Base has the ID ${knowledgeBaseId}.`}
        backHref={knowledgeBasesPaths.list}
        backText="View Knowledge Bases (KB)"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="Knowledge Base"
        onRetry={() => void refetch()}
      />
    );
  }
  // The default name skips the names in use, so the form waits for the data sources
  if (isPending || !knowledgeBase || dataSources.isPending) {
    return <LoadingState text="Loading Knowledge Base" />;
  }
  return (
    <AddDataSourceForm
      knowledgeBase={knowledgeBase}
      takenNames={(dataSources.data ?? []).map((dataSource) => dataSource.name)}
    />
  );
}
