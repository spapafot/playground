import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { useFollowLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { BackupsTable } from '../../backups/BackupsTable';
import { StatusLabel } from '../../components/LastUpdated';
import { getOnOffDisplay } from '../../dynamodb-format';
import { dynamodbPaths } from '../../dynamodb-paths';
import type { TableDetail } from '../../dynamodb-types';
import { PITR_DESCRIPTION } from '../settings-pages/EditPitrPage';

function PointInTimeRecoveryContainer({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const pitr = table.pointInTimeRecovery;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Point-in-time recovery" />}
          description={PITR_DESCRIPTION}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button href={dynamodbPaths.editPitr(table.name)} onFollow={followLink}>
                Edit
              </Button>
              <Button
                disabled={!pitr.enabled}
                href={dynamodbPaths.restorePointInTime(table.name)}
                onFollow={followLink}
              >
                Restore to point in time
              </Button>
            </SpaceBetween>
          }
        >
          Point-in-time recovery (PITR)
        </Header>
      }
    >
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'Status',
            value: <StatusLabel display={getOnOffDisplay(pitr.enabled)} />,
          },
          {
            label: 'Backup recovery period',
            value:
              pitr.enabled && pitr.recoveryPeriodInDays !== null
                ? `${pitr.recoveryPeriodInDays} ${pitr.recoveryPeriodInDays === 1 ? 'day' : 'days'}`
                : EMPTY_VALUE,
          },
          {
            label: 'Earliest restore date',
            value: pitr.enabled ? formatDateTime(pitr.earliestRestorableTime) : EMPTY_VALUE,
          },
          {
            label: 'Latest restore date',
            value: pitr.enabled ? formatDateTime(pitr.latestRestorableTime) : EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}

/** Built without a capture: point-in-time recovery and the table's on-demand backups. */
export function BackupsTab({ table }: { table: TableDetail }) {
  return (
    <SpaceBetween size="l">
      <PointInTimeRecoveryContainer table={table} />
      <BackupsTable tableName={table.name} variant="container" />
    </SpaceBetween>
  );
}
