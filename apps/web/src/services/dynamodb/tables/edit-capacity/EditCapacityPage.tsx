import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useUpdateTable } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import {
  buildCapacityUpdate,
  capacityValuesFromTable,
  hasCapacityErrors,
  validateCapacity,
  type CapacityErrors,
} from '../capacity/capacity-form';
import { CapacitySettingsFields } from '../capacity/CapacitySettingsFields';
import { TableLoader } from '../TableLoader';

const NO_ERRORS: CapacityErrors = {};
const PAGE_TITLE = 'Edit read/write capacity';

function EditCapacityForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const [values, setValues] = useState(() => capacityValuesFromTable(table));
  // Errors stay hidden until the first submit, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateCapacity(values) : NO_ERRORS;
  const tablePath = dynamodbPaths.table(table.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasCapacityErrors(validateCapacity(values))) {
      return;
    }
    const update = buildCapacityUpdate(table, values);
    if (!update) {
      navigate(tablePath);
      return;
    }
    updateTable.mutate(update, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The read/write capacity settings of ${table.name} were updated.`,
        });
        navigate(tablePath);
      },
      onError: (error) => reportError(error, 'Failed to update the read/write capacity'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{PAGE_TITLE}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateTable.isPending}
            onCancel={() => navigate(tablePath)}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Read/write capacity settings" />}>
              Read/write capacity settings
            </Header>
          }
        >
          <CapacitySettingsFields
            values={values}
            errors={errors}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          />
        </Container>
      </Form>
    </form>
  );
}

export function EditCapacityPage() {
  return <TableLoader>{(table) => <EditCapacityForm table={table} />}</TableLoader>;
}
