import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { ResourceListPage } from '../components/ResourceListPage';
import { formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import {
  useCodeSigningConfigs,
  useDeleteCodeSigningConfig,
  type CodeSigningConfig,
} from './code-signing-api';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<CodeSigningConfig>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: (item) => (
      <RouterLink href={lambdaPaths.codeSigningConfig(item.arn)}>{item.id}</RouterLink>
    ),
    sortingField: 'id',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (item) => item.description || EMPTY_VALUE,
    sortingField: 'description',
  },
  {
    id: 'policy',
    header: 'Signature validation policy',
    cell: (item) => item.untrustedArtifactPolicy,
    sortingField: 'untrustedArtifactPolicy',
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (item) => formatRelativeTime(item.lastModified),
    sortingField: 'lastModified',
  },
];

/** Side navigation > Code signing configurations. */
export function CodeSigningConfigListPage() {
  const navigate = useNavigate();
  const query = useCodeSigningConfigs();
  const deleteConfig = useDeleteCodeSigningConfig();
  const [deleting, setDeleting] = useState<CodeSigningConfig | null>(null);
  return (
    <>
      <ResourceListPage
        title="Code signing configurations"
        description="A code signing configuration names the signing profiles that you trust, and what Lambda does with code that fails the check."
        resourceLabel="code signing configurations"
        query={query}
        columns={COLUMN_DEFINITIONS}
        rowId={(item) => item.id}
        searchText={(item) => `${item.id} ${item.description} ${item.untrustedArtifactPolicy}`}
        defaultSortingField="id"
        createLabel="Create configuration"
        createHref={lambdaPaths.createCodeSigningConfig}
        rowActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(lambdaPaths.editCodeSigningConfig(selected.arn))}
            >
              Edit
            </Button>
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="code signing configuration"
          name={deleting.id}
          resourceKey={deleting.arn}
          mutation={deleteConfig}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
