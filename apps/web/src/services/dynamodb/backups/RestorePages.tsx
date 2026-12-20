import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DateTimeField } from '../../../components/DateTimeField';
import {
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatUtcDateTime } from '../dynamodb-format';
import { isTableChildArn } from '../s3-uri';
import { dynamodbPaths } from '../dynamodb-paths';
import type { TableDetail } from '../dynamodb-types';
import { TableLoader } from '../tables/TableLoader';
import { useBackup, useRestoreFromBackup, useRestoreToPointInTime } from './backups-queries';
import { RestoreTableForm } from './RestoreTableForm';

/** Built without a capture: restores an on-demand backup to a new table. */
export function RestoreBackupPage() {
  const { arn: backupArn = '' } = useParams();
  const isWellFormed = isTableChildArn(backupArn, 'backup');
  const backup = useBackup(isWellFormed ? backupArn : '');
  const restore = useRestoreFromBackup(backupArn);

  if (!isWellFormed || (backup.error && isNotFound(backup.error))) {
    return (
      <NotFoundState
        title="Backup not found"
        message="The backup does not exist in this Region."
        backHref={dynamodbPaths.backups}
        backText="Go to Backups"
      />
    );
  }
  if (backup.error) {
    return (
      <ResourceErrorAlert
        error={backup.error}
        resourceLabel="backup"
        onRetry={() => void backup.refetch()}
      />
    );
  }
  if (!backup.data) {
    return <LoadingState text="Loading backup" />;
  }
  return (
    <RestoreTableForm
      sourceDescription={`Restore the backup ${backup.data.name} of ${backup.data.tableName} to a new table.`}
      restore={restore}
      buildInput={(options) => options}
      cancelPath={dynamodbPaths.backups}
    />
  );
}

type RestorePoint = 'latest' | 'specific';

function validateRestoreTime(value: DateTimeValue, table: TableDetail): string | undefined {
  if (!isDateTimeComplete(value)) {
    return 'Enter a date and a time.';
  }
  const time = new Date(utcToIso(value)).getTime();
  const { earliestRestorableTime, latestRestorableTime } = table.pointInTimeRecovery;
  const isTooEarly =
    earliestRestorableTime !== null && time < new Date(earliestRestorableTime).getTime();
  const isTooLate =
    latestRestorableTime !== null && time > new Date(latestRestorableTime).getTime();
  return isTooEarly || isTooLate
    ? 'Choose a time between the earliest and the latest restorable times.'
    : undefined;
}

function PointInTimeRestoreForm({ table }: { table: TableDetail }) {
  const restore = useRestoreToPointInTime(table.name);
  const [restorePoint, setRestorePoint] = useState<RestorePoint>('latest');
  const [restoreTime, setRestoreTime] = useState<DateTimeValue>(EMPTY_DATE_TIME);
  const [hasValidated, setHasValidated] = useState(false);
  const { earliestRestorableTime, latestRestorableTime } = table.pointInTimeRecovery;
  const timeError =
    hasValidated && restorePoint === 'specific'
      ? validateRestoreTime(restoreTime, table)
      : undefined;

  if (!table.pointInTimeRecovery.enabled) {
    return (
      <NotFoundState
        title="Point-in-time recovery is off"
        message={`Turn on point-in-time recovery for ${table.name} to restore it to a point in time.`}
        backHref={dynamodbPaths.table(table.name, 'backups')}
        backText="Go to the table's backups"
      />
    );
  }

  return (
    <RestoreTableForm
      sourceDescription={`Restore ${table.name} as it was at a point in time to a new table.`}
      restore={restore}
      cancelPath={dynamodbPaths.table(table.name, 'backups')}
      onValidate={() => {
        setHasValidated(true);
        return restorePoint === 'latest' || !validateRestoreTime(restoreTime, table);
      }}
      buildInput={(options) =>
        restorePoint === 'latest' ? options : { ...options, restoreDateTime: utcToIso(restoreTime) }
      }
      sourceFields={
        <SpaceBetween size="l">
          <FormField
            label="Restore point"
            description={`Earliest restorable time: ${formatUtcDateTime(earliestRestorableTime)}. Latest restorable time: ${formatUtcDateTime(latestRestorableTime)}.`}
          >
            <RadioGroup
              ariaLabel="Restore point"
              value={restorePoint}
              onChange={({ detail }) => setRestorePoint(detail.value as RestorePoint)}
              items={[
                { value: 'latest', label: 'Latest restorable time' },
                { value: 'specific', label: 'Specify date and time' },
              ]}
            />
          </FormField>
          {restorePoint === 'specific' && (
            <DateTimeField
              label="Date and time to restore"
              value={restoreTime}
              constraintText="In UTC."
              errorText={timeError}
              onChange={setRestoreTime}
            />
          )}
        </SpaceBetween>
      }
    />
  );
}

/** Built without a capture: restores a table with point-in-time recovery to a new table. */
export function RestorePointInTimePage() {
  return <TableLoader>{(table) => <PointInTimeRestoreForm table={table} />}</TableLoader>;
}
