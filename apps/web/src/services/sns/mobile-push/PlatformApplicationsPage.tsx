import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { snsPaths } from '../sns-paths';
import { PUSH_SERVICE_LABELS } from './credentials-model';
import { useDeletePlatformApplication, usePlatformApplications } from './mobile-push-queries';
import type { Platform, PlatformApplication } from './mobile-push-types';

function platformLabel(application: PlatformApplication): string {
  return PUSH_SERVICE_LABELS[application.platform as Platform] ?? application.platform;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<PlatformApplication>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ arn, name }) => (
      <RouterLink href={snsPaths.platformApplication(arn)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'platform',
    header: 'Push notification platform',
    cell: platformLabel,
    sortingField: 'platform',
  },
  { id: 'arn', header: 'ARN', cell: ({ arn }) => arn, sortingField: 'arn' },
];

/** Built without a capture. */
export function PlatformApplicationsPage() {
  const navigate = useNavigate();
  const query = usePlatformApplications();
  const deletion = useDeletePlatformApplication();
  const [applicationToDelete, setApplicationToDelete] = useState<PlatformApplication | null>(null);
  const createButton = (
    <Button onClick={() => navigate(snsPaths.createPlatformApplication)}>
      Create platform application
    </Button>
  );

  return (
    <>
      <ResourceTable
        title="Platform applications"
        description="Applications that receive push notifications on mobile devices. AWS Emulator stores applications and their endpoints, but sends no push notifications."
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ name }) => name}
        getSearchTexts={(application) => [
          application.name,
          platformLabel(application),
          application.arn,
        ]}
        emptyTitle="No platform applications"
        emptyDescription="To get started, create a platform application."
        emptyAction={createButton}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setApplicationToDelete(selected ?? null)}>
              Delete
            </Button>
            <Button variant="primary" onClick={() => navigate(snsPaths.createPlatformApplication)}>
              Create platform application
            </Button>
          </SpaceBetween>
        )}
      />
      {applicationToDelete && (
        <DeleteResourceModal
          resourceType="platform application"
          name={applicationToDelete.name}
          deletion={deletion}
          variables={applicationToDelete.arn}
          onDismiss={() => setApplicationToDelete(null)}
        >
          Its endpoints are deleted with it.
        </DeleteResourceModal>
      )}
    </>
  );
}
