import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { CreatePromptVersionModal } from './CreatePromptVersionModal';
import { DeletePromptVersionModal } from './DeletePromptModal';
import { promptPaths } from './prompt-paths';
import { usePromptVersions } from './prompt-queries';
import type { Prompt, PromptSummary } from './prompt-types';

const COLUMNS: TableProps.ColumnDefinition<PromptSummary>[] = [
  {
    id: 'version',
    header: 'Version',
    cell: ({ id, version }) => (
      <RouterLink href={promptPaths.version(id, version)}>{`Version ${version}`}</RouterLink>
    ),
    sortingComparator: (first, second) => Number(first.version) - Number(second.version),
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (version) => version.description ?? EMPTY_VALUE,
    sortingField: 'description',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (version) => formatDateTime(version.createdAt),
    sortingField: 'createdAt',
  },
];

export function PromptVersionsTable({ prompt }: { prompt: Prompt }) {
  const query = usePromptVersions(prompt.id);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingVersion, setDeletingVersion] = useState<string | null>(null);

  return (
    <>
      <ResourceTable
        title="Prompt versions"
        variant="container"
        query={query}
        columnDefinitions={COLUMNS}
        getKey={({ version }) => version}
        getName={({ version }) => `Version ${version}`}
        getSearchTexts={({ version, description }) => [`Version ${version}`, description ?? '']}
        emptyTitle="No versions"
        emptyDescription="Create a version to use this prompt in an application."
        isSelectable
        isDescending
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete version"
              disabled={!selected}
              onClick={() => setDeletingVersion(selected?.version ?? null)}
            >
              Delete
            </Button>
            <Button onClick={() => setIsCreating(true)}>Create version</Button>
          </SpaceBetween>
        )}
      />
      {isCreating && (
        <CreatePromptVersionModal prompt={prompt} onDismiss={() => setIsCreating(false)} />
      )}
      {deletingVersion !== null && (
        <DeletePromptVersionModal
          prompt={prompt}
          version={deletingVersion}
          onDismiss={() => setDeletingVersion(null)}
        />
      )}
    </>
  );
}
