import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useUpdatePointInTimeRecovery } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import { TableLoader } from '../TableLoader';
import { TableSettingsForm } from './TableSettingsForm';

export const MIN_RECOVERY_DAYS = 1;
export const MAX_RECOVERY_DAYS = 35;

export const PITR_DESCRIPTION =
  'When you turn on point-in-time recovery (PITR), DynamoDB backs up your table data automatically so that you can restore to any given second in the preceding 1 to 35 days.';

export function validateRecoveryPeriod(text: string): string | undefined {
  const trimmed = text.trim();
  const days = Number(trimmed);
  return /^\d+$/.test(trimmed) && days >= MIN_RECOVERY_DAYS && days <= MAX_RECOVERY_DAYS
    ? undefined
    : `Enter a whole number of days from ${MIN_RECOVERY_DAYS} to ${MAX_RECOVERY_DAYS}.`;
}

function EditPitrForm({ table }: { table: TableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdatePointInTimeRecovery(table.name);
  const current = table.pointInTimeRecovery;
  const [enabled, setEnabled] = useState(current.enabled);
  const [period, setPeriod] = useState(String(current.recoveryPeriodInDays ?? MAX_RECOVERY_DAYS));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const periodError = hasSubmitted && enabled ? validateRecoveryPeriod(period) : undefined;
  const tablePath = dynamodbPaths.table(table.name);

  function save(): void {
    setHasSubmitted(true);
    if (enabled && validateRecoveryPeriod(period)) {
      return;
    }
    const days = Number(period.trim());
    if (enabled === current.enabled && (!enabled || days === current.recoveryPeriodInDays)) {
      navigate(tablePath);
      return;
    }
    update.mutate(enabled ? { enabled, recoveryPeriodInDays: days } : { enabled }, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Point-in-time recovery for ${table.name} is ${enabled ? 'on' : 'off'}.`,
        });
        navigate(tablePath);
      },
      onError: (error) => reportError(error, 'Failed to update point-in-time recovery'),
    });
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Edit point-in-time recovery settings"
      isSubmitting={update.isPending}
      onSubmit={save}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Point-in-time recovery" />}
            description={`${PITR_DESCRIPTION} Additional charges apply.`}
          >
            Point-in-time recovery
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
            Turn on point-in-time recovery
          </Checkbox>
          {enabled && (
            <FormField
              label="Backup recovery period"
              description="The number of days DynamoDB keeps the continuous backups."
              constraintText={`From ${MIN_RECOVERY_DAYS} to ${MAX_RECOVERY_DAYS} days.`}
              errorText={periodError}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={period}
                ariaLabel="Backup recovery period in days"
                onChange={({ detail }) => setPeriod(detail.value)}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </TableSettingsForm>
  );
}

/** Built without a capture. */
export function EditPitrPage() {
  return <TableLoader>{(table) => <EditPitrForm table={table} />}</TableLoader>;
}
