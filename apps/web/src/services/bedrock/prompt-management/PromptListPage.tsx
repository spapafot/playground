import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeletePromptModal } from './DeletePromptModal';
import { promptPaths } from './prompt-paths';
import { usePrompts } from './prompt-queries';
import type { PromptSummary } from './prompt-types';

const COLUMNS: TableProps.ColumnDefinition<PromptSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (prompt) => <RouterLink href={promptPaths.prompt(prompt.id)}>{prompt.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  // Bedrock lets two prompts share a name, so the ID tells them apart
  { id: 'id', header: 'ID', cell: (prompt) => prompt.id, sortingField: 'id' },
  {
    id: 'description',
    header: 'Description',
    cell: (prompt) => prompt.description ?? EMPTY_VALUE,
    sortingField: 'description',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (prompt) => formatDateTime(prompt.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: (prompt) => formatDateTime(prompt.updatedAt),
    sortingField: 'updatedAt',
  },
];

/** Prompts, built without a capture (docs/screens/bedrock-prompt-management.md). */
export function PromptListPage() {
  const navigate = useNavigate();
  const query = usePrompts();
  const [deleting, setDeleting] = useState<PromptSummary | null>(null);
  const createButton = (
    <Button variant="primary" onClick={() => navigate(promptPaths.create)}>
      Create prompt
    </Button>
  );

  return (
    <>
      <ResourceTable
        title="Prompts"
        description="Create, test and version prompts, and use them in your applications."
        query={query}
        columnDefinitions={COLUMNS}
        getKey={(prompt) => prompt.id}
        getName={(prompt) => prompt.name}
        getSearchTexts={(prompt) => [prompt.name, prompt.id, prompt.description ?? '']}
        emptyTitle="No prompts"
        emptyDescription="No prompts to display"
        emptyAction={createButton}
        isSelectable
        defaultSorting={{ columnId: 'updatedAt', isDescending: true }}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
              Delete
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {deleting && <DeletePromptModal prompt={deleting} onDismiss={() => setDeleting(null)} />}
    </>
  );
}
