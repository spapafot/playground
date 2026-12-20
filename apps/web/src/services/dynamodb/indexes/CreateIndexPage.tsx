import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { NotFoundState } from '../../../components/NotFoundState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { dynamodbPaths } from '../dynamodb-paths';
import { useCreateGlobalIndex, useCreateVectorIndex } from '../dynamodb-queries';
import type { KeyAttribute, TableDetail } from '../dynamodb-types';
import { TableSettingsForm } from '../tables/settings-pages/TableSettingsForm';
import { TableLoader } from '../tables/TableLoader';
import {
  createIndexDraft,
  createVectorIndexDraft,
  hasIndexDraftErrors,
  toGlobalIndexInput,
  toVectorIndexInput,
  validateIndexDraft,
  validateVectorIndexDraft,
  type IndexContext,
  type IndexDraft,
  type VectorIndexDraft,
} from './index-form';
import { IndexFormFields, VectorIndexFormFields } from './IndexFormFields';

/** The table's key attributes and every index name in use, which a new index must not clash with. */
function indexContextOf(table: TableDetail): IndexContext {
  const keyAttributes: KeyAttribute[] = [
    table.partitionKey,
    ...(table.sortKey ? [table.sortKey] : []),
    ...table.indexes.flatMap((index) => [
      index.partitionKey,
      ...(index.sortKey ? [index.sortKey] : []),
    ]),
  ];
  return {
    partitionKey: table.partitionKey,
    sortKey: table.sortKey,
    keyAttributes,
    takenIndexNames: [
      ...table.indexes.map((index) => index.name),
      ...table.vectorIndexes.map((index) => index.name),
    ],
  };
}

function CreateGlobalIndexForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createIndex = useCreateGlobalIndex(table.name);
  const [draft, setDraft] = useState<IndexDraft>(() => createIndexDraft('GSI'));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const context = indexContextOf(table);
  const errors = hasSubmitted ? validateIndexDraft(draft, context) : {};

  function create(): void {
    setHasSubmitted(true);
    if (hasIndexDraftErrors(validateIndexDraft(draft, context))) {
      return;
    }
    const input = toGlobalIndexInput(draft);
    createIndex.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Creating the ${input.name} index. It will be available once DynamoDB has filled it.`,
        });
        navigate(dynamodbPaths.table(table.name, 'indexes'));
      },
      onError: (error) => reportError(error, `Failed to create the ${input.name} index`),
    });
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Create global secondary index"
      submitLabel="Create index"
      returnTab="indexes"
      isSubmitting={createIndex.isPending}
      onSubmit={create}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Index details" />}
            description={
              table.billingMode === 'PROVISIONED'
                ? "The index gets the table's read and write capacity."
                : undefined
            }
          >
            Index details
          </Header>
        }
      >
        <IndexFormFields
          draft={draft}
          errors={errors}
          tablePartitionKey={table.partitionKey}
          onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
        />
      </Container>
    </TableSettingsForm>
  );
}

function CreateVectorIndexForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createIndex = useCreateVectorIndex(table.name);
  const [draft, setDraft] = useState<VectorIndexDraft>(createVectorIndexDraft);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const context = indexContextOf(table);
  const errors = hasSubmitted ? validateVectorIndexDraft(draft, context) : {};

  function create(): void {
    setHasSubmitted(true);
    if (hasIndexDraftErrors(validateVectorIndexDraft(draft, context))) {
      return;
    }
    const input = toVectorIndexInput(draft);
    createIndex.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Creating the ${input.name} vector index.` });
        navigate(dynamodbPaths.table(table.name, 'indexes'));
      },
      onError: (error) => reportError(error, `Failed to create the ${input.name} vector index`),
    });
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Create vector index"
      submitLabel="Create vector index"
      returnTab="indexes"
      isSubmitting={createIndex.isPending}
      onSubmit={create}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Vector indexes" />}
            description="Items without the vector attribute, or with a vector of another size, are left out of the index."
          >
            Vector index details
          </Header>
        }
      >
        <VectorIndexFormFields
          draft={draft}
          errors={errors}
          onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
        />
      </Container>
    </TableSettingsForm>
  );
}

/** Built without a capture. */
export function CreateIndexPage() {
  return <TableLoader>{(table) => <CreateGlobalIndexForm table={table} />}</TableLoader>;
}

/** Built without a capture. DynamoDB has vector indexes for on-demand tables only. */
export function CreateVectorIndexPage() {
  return (
    <TableLoader>
      {(table) =>
        table.billingMode === 'PAY_PER_REQUEST' ? (
          <CreateVectorIndexForm table={table} />
        ) : (
          <NotFoundState
            title="Vector indexes need an on-demand table"
            message={`${table.name} uses provisioned capacity. Switch it to on-demand to create a vector index.`}
            backHref={dynamodbPaths.table(table.name, 'indexes')}
            backText="Go to the table's indexes"
          />
        )
      }
    </TableLoader>
  );
}
