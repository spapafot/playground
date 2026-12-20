import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatTableClass } from '../../dynamodb-format';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useUpdateTable } from '../../dynamodb-queries';
import type { TableClass, TableDetail } from '../../dynamodb-types';
import { TABLE_CLASS_TILES } from '../create-table/TableSettingsSection';
import { TableLoader } from '../TableLoader';
import { TableSettingsForm } from './TableSettingsForm';

function UpdateTableClassForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const [tableClass, setTableClass] = useState<TableClass>(table.tableClass);
  const tablePath = dynamodbPaths.table(table.name);

  function save(): void {
    if (tableClass === table.tableClass) {
      navigate(tablePath);
      return;
    }
    updateTable.mutate(
      { tableClass },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `The table class of ${table.name} is changing to ${formatTableClass(tableClass)}.`,
          });
          navigate(tablePath);
        },
        onError: (error) => reportError(error, 'Failed to update the table class'),
      },
    );
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Update table class"
      isSubmitting={updateTable.isPending}
      onSubmit={save}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Table class" />}
            description="Choose a table class to optimize your table's cost based on your workload requirements and data access patterns."
          >
            Table class
          </Header>
        }
      >
        <Tiles
          ariaLabel="Table class"
          columns={2}
          value={tableClass}
          items={TABLE_CLASS_TILES}
          onChange={({ detail }) => setTableClass(detail.value as TableClass)}
        />
      </Container>
    </TableSettingsForm>
  );
}

/** Built without a capture. */
export function UpdateTableClassPage() {
  return <TableLoader>{(table) => <UpdateTableClassForm table={table} />}</TableLoader>;
}
