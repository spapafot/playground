import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { MaintenanceModal } from './MaintenanceModal';
import { useSetFileRemoval } from './table-buckets-queries';
import type { TableBucketDetail } from './table-buckets-types';

const DEFAULT_UNREFERENCED_DAYS = 3;
const DEFAULT_NONCURRENT_DAYS = 10;

/** "Unreferenced file removal", the one maintenance setting of a whole table bucket. */
export function FileRemovalSection({ bucket }: { bucket: TableBucketDetail }) {
  const { isEnabled, unreferencedDays, nonCurrentDays } = bucket.fileRemoval;
  const setFileRemoval = useSetFileRemoval(bucket.name);
  const [isEditing, setIsEditing] = useState(false);

  function openEdit(): void {
    // Otherwise the dialog opens with the error of the last try
    setFileRemoval.reset();
    setIsEditing(true);
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="Deletes the files that no snapshot of a table refers to, in every table of this bucket."
            actions={<Button onClick={openEdit}>Edit</Button>}
          >
            Unreferenced file removal
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: isEnabled ? 'Enabled' : 'Disabled' },
            { label: 'Unreferenced files (days)', value: unreferencedDays ?? EMPTY_VALUE },
            { label: 'Noncurrent files (days)', value: nonCurrentDays ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      {isEditing && (
        <MaintenanceModal
          title="Edit unreferenced file removal"
          settingName="Unreferenced file removal"
          stored={bucket.fileRemoval}
          isEnabled={isEnabled}
          numberFields={[
            {
              label: 'Unreferenced files (days)',
              description: 'Files that no snapshot refers to become noncurrent after this time.',
              value: unreferencedDays ?? DEFAULT_UNREFERENCED_DAYS,
              range: { min: 1 },
            },
            {
              label: 'Noncurrent files (days)',
              description: 'Noncurrent files are deleted after this time.',
              value: nonCurrentDays ?? DEFAULT_NONCURRENT_DAYS,
              range: { min: 1 },
            },
          ]}
          successMessage="Successfully edited unreferenced file removal."
          mutation={setFileRemoval}
          toSettings={(isOn, [unreferenced = 0, nonCurrent = 0]) => ({
            isEnabled: isOn,
            unreferencedDays: unreferenced,
            nonCurrentDays: nonCurrent,
          })}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </>
  );
}
