import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { DataSourceFields } from './DataSourceFields';
import {
  defaultDataSourceName,
  validateResourceName,
  validateS3Uri,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useCreateDataSource, useDataSources, useKnowledgeBase } from './knowledge-bases-queries';
import type { KnowledgeBase } from './knowledge-bases-types';
import { isMissingResource } from '../bedrock-errors';

function AddDataSourceForm({
  knowledgeBase,
  takenNames,
}: {
  knowledgeBase: KnowledgeBase;
  takenNames: string[];
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createDataSource = useCreateDataSource();
  const [name, setName] = useState(() => defaultDataSourceName(knowledgeBase.name, takenNames));
  const [s3Uri, setS3Uri] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = validateResourceName(name);
  const s3UriError = validateS3Uri(s3Uri);
  const detailsPath = knowledgeBasesPaths.knowledgeBase(knowledgeBase.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError !== null || s3UriError !== null) return;
    createDataSource.mutate(
      { knowledgeBaseId: knowledgeBase.id, input: { name, s3Uri } },
      {
        onSuccess: (dataSource) => {
          notify({ type: 'success', content: `Data source ${dataSource.name} added.` });
          navigate(detailsPath);
        },
        onError: (error) => reportError(error, 'Failed to add data source'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add data source</Header>}
        actions={
          <FormActions
            submitLabel="Add data source"
            isSubmitting={createDataSource.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <DataSourceFields
          name={name}
          onNameChange={setName}
          s3Uri={s3Uri}
          onS3UriChange={setS3Uri}
          nameError={hasSubmitted ? nameError : null}
          s3UriError={hasSubmitted ? s3UriError : null}
        />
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
