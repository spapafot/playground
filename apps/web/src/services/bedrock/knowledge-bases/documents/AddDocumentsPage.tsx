import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../shell/notifications';
import { isMissingResource } from '../../bedrock-errors';
import { hasErrors } from '../../components/form-errors';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import { useAddDocuments, useDataSource, useDocuments } from '../knowledge-bases-queries';
import type { DataSource } from '../knowledge-bases-types';
import {
  type DocumentDraft,
  documentId,
  type DocumentOrigin,
  emptyDocument,
  isMissingFile,
  MAX_NEW_DOCUMENTS,
  missingFileError,
  toNewDocument,
  totalSizeError,
  validateDocuments,
} from './document-form';
import { DocumentFields } from './DocumentFields';

const TITLES: Record<DocumentOrigin, string> = {
  DIRECT: 'Add documents directly',
  S3: 'Add S3 documents',
};

/** Bedrock takes single documents of these data sources, the S3 one only from Amazon S3. */
function takesDocuments({ type }: DataSource, origin: DocumentOrigin): boolean {
  return type === 'CUSTOM' || (type === 'S3' && origin === 'S3');
}

function AddDocumentsForm({
  dataSource,
  origin,
}: {
  dataSource: DataSource;
  origin: DocumentOrigin;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const { id: dataSourceId, knowledgeBaseId } = dataSource;
  const { data: existingDocuments } = useDocuments(knowledgeBaseId, dataSourceId);
  const addDocuments = useAddDocuments();
  const [drafts, setDrafts] = useState<DocumentDraft[]>(() => [emptyDocument(0)]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const kind = { origin, hasIds: dataSource.type === 'CUSTOM' };
  const errors = validateDocuments(drafts, kind);
  const sizeError = totalSizeError(drafts, kind);
  const saveError = isMissingFile(addDocuments.error) ? undefined : addDocuments.error?.message;
  const existingIds = new Set(existingDocuments?.map(({ id }) => id));
  const detailsPath = knowledgeBasesPaths.dataSource(knowledgeBaseId, dataSourceId);

  function change(key: number, changes: Partial<DocumentDraft>): void {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)),
    );
  }

  function addDraft(): void {
    setDrafts((current) => [...current, emptyDocument((current.at(-1)?.key ?? 0) + 1)]);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors) || sizeError) return;
    addDocuments.mutate(
      {
        knowledgeBaseId,
        dataSourceId,
        readDocuments: () => Promise.all(drafts.map((draft) => toNewDocument(draft, kind))),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content:
              drafts.length === 1
                ? '1 document is being added.'
                : `${drafts.length} documents are being added.`,
          });
          navigate(detailsPath);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Configure the documents that you want to add to this data source."
          >
            {TITLES[origin]}
          </Header>
        }
        errorText={(hasSubmitted && sizeError) || saveError}
        actions={
          <FormActions
            submitLabel="Add"
            isSubmitting={addDocuments.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">
            The emulator reads every document as plain text, so it finds no text in PDF, Word or
            Excel files, and a query returns only the beginning of a document. The documents are
            indexed at once, without a sync.
          </Alert>
          {drafts.map((draft, index) => (
            <DocumentFields
              key={draft.key}
              number={index + 1}
              kind={kind}
              value={draft}
              errors={{
                ...(hasSubmitted && errors[index]),
                ...(!errors[index]?.s3Uri && {
                  s3Uri: missingFileError(addDocuments.error, draft.s3Uri),
                }),
              }}
              replacesDocument={existingIds.has(documentId(draft, kind))}
              onChange={(changes) => change(draft.key, changes)}
              onRemove={
                drafts.length === 1
                  ? undefined
                  : () => setDrafts((current) => current.filter(({ key }) => key !== draft.key))
              }
            />
          ))}
          <FormField constraintText={`You can add up to ${MAX_NEW_DOCUMENTS} documents`}>
            <Button
              formAction="none"
              disabled={drafts.length >= MAX_NEW_DOCUMENTS}
              onClick={addDraft}
            >
              Add document
            </Button>
          </FormField>
        </SpaceBetween>
      </Form>
    </form>
  );
}

function AddDocuments({ origin }: { origin: DocumentOrigin }) {
  const { knowledgeBaseId = '', dataSourceId = '' } = useParams();
  const {
    data: dataSource,
    error,
    isPending,
    refetch,
  } = useDataSource(knowledgeBaseId, dataSourceId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Data source not found"
        message={`The Knowledge Base has no data source with the ID ${dataSourceId}.`}
        backHref={knowledgeBasesPaths.knowledgeBase(knowledgeBaseId)}
        backText="View the Knowledge Base"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="data source"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending || !dataSource) return <LoadingState text="Loading data source" />;
  if (!takesDocuments(dataSource, origin)) {
    return (
      <NotFoundState
        title="You can't add these documents"
        message={`The data source ${dataSource.name} takes no documents from this form.`}
        backHref={knowledgeBasesPaths.dataSource(knowledgeBaseId, dataSourceId)}
        backText="View the data source"
      />
    );
  }
  return <AddDocumentsForm dataSource={dataSource} origin={origin} />;
}

/** "Add documents directly" (docs/screens/bedrock-knowledge-bases.md). */
export function AddDocumentsPage() {
  return <AddDocuments origin="DIRECT" />;
}

/** "Add S3 documents", from the AWS guide, built without a capture. */
export function AddS3DocumentsPage() {
  return <AddDocuments origin="S3" />;
}
