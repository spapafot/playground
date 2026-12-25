import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { formatBytes } from '../s3-format';
import { EditSynchronizationModal } from './EditSynchronizationModal';
import { DEFAULT_SYNCHRONIZATION, IMPORT_TRIGGER_LABELS } from './file-system-text';
import type { FileSystemDetail } from './file-systems-types';

const RULES_DESCRIPTION = 'What S3 Files copies from the bucket to the file system, and when.';

export function SynchronizationTab({ fileSystem }: { fileSystem: FileSystemDetail }) {
  const [isEditing, setIsEditing] = useState(false);
  const synchronization = fileSystem.synchronization ?? DEFAULT_SYNCHRONIZATION;

  return (
    <SpaceBetween size="l">
      <Table
        items={synchronization.importRules}
        trackBy="prefix"
        wrapLines
        ariaLabels={{ tableLabel: 'Import data rules' }}
        header={
          <Header
            variant="h2"
            description={
              fileSystem.synchronization
                ? RULES_DESCRIPTION
                : `${RULES_DESCRIPTION} The default rules apply.`
            }
            actions={<Button onClick={() => setIsEditing(true)}>Edit</Button>}
          >
            Import data rules
          </Header>
        }
        columnDefinitions={[
          {
            id: 'prefix',
            header: 'Prefix',
            cell: ({ prefix }) =>
              prefix || <Box color="text-body-secondary">Entire file system</Box>,
            isRowHeader: true,
          },
          {
            id: 'trigger',
            header: 'Import data',
            cell: ({ trigger }) => IMPORT_TRIGGER_LABELS[trigger],
          },
          {
            id: 'sizeLessThan',
            header: 'Files smaller than',
            cell: ({ sizeLessThan }) =>
              sizeLessThan === 0 ? 'None, metadata only' : formatBytes(sizeLessThan),
          },
        ]}
      />
      <Container header={<Header variant="h2">Expiration data rules</Header>}>
        <KeyValuePairs
          items={[
            { label: 'Days after last access', value: String(synchronization.expirationDays) },
          ]}
        />
      </Container>
      {isEditing && (
        <EditSynchronizationModal
          fileSystemId={fileSystem.id}
          current={fileSystem.synchronization}
          onDismiss={() => setIsEditing(false)}
        />
      )}
    </SpaceBetween>
  );
}
