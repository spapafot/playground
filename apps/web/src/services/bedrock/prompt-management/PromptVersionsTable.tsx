import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { DeletePromptVersionModal } from './DeletePromptModal';
import { promptPaths } from './prompt-paths';
import { usePromptVersions } from './prompt-queries';
import type { Prompt, PromptSummary } from './prompt-types';

const COLUMNS: TableProps.ColumnDefinition<PromptSummary>[] = [
  {
    id: 'version',
    header: 'Name',
    cell: ({ id, version }) => (
      <RouterLink href={promptPaths.version(id, version)}>{`Version ${version}`}</RouterLink>
    ),
    sortingComparator: (first, second) => Number(first.version) - Number(second.version),
    isRowHeader: true,
  },
  {
    id: 'createdAt',
    header: 'Date created',
    cell: (version) => formatDateTime(version.createdAt),
    sortingField: 'createdAt',
  },
];

export function PromptVersionsTable({ prompt }: { prompt: Prompt }) {
  const query = usePromptVersions(prompt.id);
  const [deletingVersion, setDeletingVersion] = useState<string | null>(null);

  return (
    <>
      <ResourceTable
        title="Prompt versions"
        info={<InfoLink topic="Prompt Management" />}
        description="A prompt version is a snapshot of a prompt message and its configuration at the moment in time that it was created."
        hidesRefresh
        variant="container"
        query={query}
        columnDefinitions={COLUMNS}
        getKey={({ version }) => version}
        getName={({ version }) => `Version ${version}`}
        getSearchTexts={({ version }) => [`Version ${version}`]}
        emptyTitle="No versions"
        emptyDescription="Create a version to use this prompt in an application."
        isSelectable
        isDescending
        renderActions={(selected) => (
          <Button
            ariaLabel="Delete version"
            disabled={!selected}
            onClick={() => setDeletingVersion(selected?.version ?? null)}
          >
            Delete
          </Button>
        )}
      />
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
