import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { useFollowLink } from '../../../../components/RouterLink';
import { dynamodbPaths } from '../../dynamodb-paths';
import type { TableDetail } from '../../dynamodb-types';
import { PITR_DESCRIPTION } from '../settings-pages/EditPitrPage';

/** Shown on the Settings tab while point-in-time recovery is off, until dismissed. */
export function PitrAlert({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const [isDismissed, setIsDismissed] = useState(false);
  if (table.pointInTimeRecovery.enabled || isDismissed) {
    return null;
  }
  return (
    <Alert
      type="info"
      dismissible
      onDismiss={() => setIsDismissed(true)}
      header="Protect your DynamoDB table from accidental writes and deletes"
      action={
        <Button href={dynamodbPaths.editPitr(table.name)} onFollow={followLink}>
          Edit PITR
        </Button>
      }
    >
      {PITR_DESCRIPTION} Additional charges apply.
    </Alert>
  );
}
