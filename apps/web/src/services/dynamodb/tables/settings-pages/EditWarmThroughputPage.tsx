import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useUpdateTable } from '../../dynamodb-queries';
import type {
  IndexWarmThroughputInput,
  TableDetail,
  TableIndex,
  UpdateTableInput,
} from '../../dynamodb-types';
import { TableLoader } from '../TableLoader';
import {
  hasWarmThroughputErrors,
  isSameWarmThroughput,
  toWarmThroughputInput,
  validateWarmThroughput,
  warmThroughputDraftOf,
  type WarmThroughputDraft,
} from '../warm-throughput/warm-throughput-form';
import { WarmThroughputFields } from '../warm-throughput/WarmThroughputFields';
import { TableSettingsForm } from './TableSettingsForm';

const WARM_THROUGHPUT_DESCRIPTION =
  'Prepare your table for planned peak events, without impacting your application performance or availability. Warm throughput can only be increased.';

/** Global indexes that report a warm throughput; one still being created has none yet. */
function warmIndexesOf(table: TableDetail): TableIndex[] {
  return table.indexes.filter((index) => index.kind === 'GSI' && index.warmThroughput !== null);
}

function initialIndexDrafts(indexes: TableIndex[]): Record<string, WarmThroughputDraft> {
  return Object.fromEntries(
    indexes.map((index) => [index.name, warmThroughputDraftOf(index.warmThroughput)]),
  );
}

/** Only what changes: DynamoDB refuses an update that sets the current values. */
function toUpdate(
  table: TableDetail,
  tableDraft: WarmThroughputDraft,
  indexDrafts: Record<string, WarmThroughputDraft>,
): UpdateTableInput | null {
  const wantedTable = toWarmThroughputInput(tableDraft);
  const currentTable = toWarmThroughputInput(warmThroughputDraftOf(table.warmThroughput));
  const changedIndexes: IndexWarmThroughputInput[] = warmIndexesOf(table)
    .map((index) => ({
      indexName: index.name,
      current: toWarmThroughputInput(warmThroughputDraftOf(index.warmThroughput)),
      wanted: toWarmThroughputInput(indexDrafts[index.name] ?? warmThroughputDraftOf(null)),
    }))
    .filter(({ current, wanted }) => !isSameWarmThroughput(current, wanted))
    .map(({ indexName, wanted }) => ({ indexName, ...wanted }));
  const update: UpdateTableInput = {
    ...(isSameWarmThroughput(wantedTable, currentTable) ? {} : { warmThroughput: wantedTable }),
    ...(changedIndexes.length > 0 ? { indexWarmThroughput: changedIndexes } : {}),
  };
  return Object.keys(update).length > 0 ? update : null;
}

function EditWarmThroughputForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const indexes = warmIndexesOf(table);
  const [tableDraft, setTableDraft] = useState(() => warmThroughputDraftOf(table.warmThroughput));
  const [indexDrafts, setIndexDrafts] = useState(() => initialIndexDrafts(indexes));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tablePath = dynamodbPaths.table(table.name);

  // The current values are the minimum, because warm throughput can only be increased
  const tableErrors = () =>
    validateWarmThroughput(
      tableDraft,
      toWarmThroughputInput(warmThroughputDraftOf(table.warmThroughput)),
    );
  const indexErrors = (index: TableIndex) =>
    validateWarmThroughput(
      indexDrafts[index.name] ?? warmThroughputDraftOf(index.warmThroughput),
      toWarmThroughputInput(warmThroughputDraftOf(index.warmThroughput)),
    );

  function save(): void {
    setHasSubmitted(true);
    const isInvalid =
      hasWarmThroughputErrors(tableErrors()) ||
      indexes.some((index) => hasWarmThroughputErrors(indexErrors(index)));
    if (isInvalid) {
      return;
    }
    const update = toUpdate(table, tableDraft, indexDrafts);
    if (!update) {
      navigate(tablePath);
      return;
    }
    updateTable.mutate(update, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The warm throughput of ${table.name} is being increased.`,
        });
        navigate(tablePath);
      },
      onError: (error) => reportError(error, 'Failed to update the warm throughput'),
    });
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Edit warm throughput"
      isSubmitting={updateTable.isPending}
      onSubmit={save}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Warm throughput" />}
            description={WARM_THROUGHPUT_DESCRIPTION}
          >
            Warm throughput
          </Header>
        }
      >
        <WarmThroughputFields
          draft={tableDraft}
          errors={hasSubmitted ? tableErrors() : {}}
          onChange={setTableDraft}
        />
      </Container>
      {indexes.map((index) => (
        <Container
          key={index.name}
          header={
            <Header variant="h2" description="Global secondary index">
              {index.name}
            </Header>
          }
        >
          <WarmThroughputFields
            indexName={index.name}
            draft={indexDrafts[index.name] ?? warmThroughputDraftOf(index.warmThroughput)}
            errors={hasSubmitted ? indexErrors(index) : {}}
            onChange={(draft) => setIndexDrafts((current) => ({ ...current, [index.name]: draft }))}
          />
        </Container>
      ))}
    </TableSettingsForm>
  );
}

/** Built without a capture: the table's warm throughput and that of each global index. */
export function EditWarmThroughputPage() {
  return <TableLoader>{(table) => <EditWarmThroughputForm table={table} />}</TableLoader>;
}
