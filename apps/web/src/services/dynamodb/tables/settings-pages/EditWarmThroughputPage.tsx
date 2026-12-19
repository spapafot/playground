import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useUpdateTable } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import { TableLoader } from '../TableLoader';
import {
  hasWarmThroughputErrors,
  toWarmThroughputInput,
  validateWarmThroughput,
  warmThroughputDraftFromTable,
} from '../warm-throughput/warm-throughput-form';
import { WarmThroughputFields } from '../warm-throughput/WarmThroughputFields';
import { TableSettingsForm } from './TableSettingsForm';

function EditWarmThroughputForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const [draft, setDraft] = useState(() => warmThroughputDraftFromTable(table));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const current = toWarmThroughputInput(warmThroughputDraftFromTable(table));
  const errors = hasSubmitted ? validateWarmThroughput(draft, current) : {};
  const tablePath = dynamodbPaths.table(table.name);

  function save(): void {
    setHasSubmitted(true);
    if (hasWarmThroughputErrors(validateWarmThroughput(draft, current))) {
      return;
    }
    const wanted = toWarmThroughputInput(draft);
    if (
      wanted.readUnitsPerSecond === current.readUnitsPerSecond &&
      wanted.writeUnitsPerSecond === current.writeUnitsPerSecond
    ) {
      navigate(tablePath);
      return;
    }
    updateTable.mutate(
      { warmThroughput: wanted },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The warm throughput of ${table.name} is being increased.`,
          });
          navigate(tablePath);
        },
        onError: (error) => reportError(error, 'Failed to update the warm throughput'),
      },
    );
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
            description="Prepare your table for planned peak events, without impacting your application performance or availability. Warm throughput can only be increased."
          >
            Warm throughput
          </Header>
        }
      >
        <WarmThroughputFields draft={draft} errors={errors} onChange={setDraft} />
      </Container>
    </TableSettingsForm>
  );
}

/** Built without a capture. */
export function EditWarmThroughputPage() {
  return <TableLoader>{(table) => <EditWarmThroughputForm table={table} />}</TableLoader>;
}
