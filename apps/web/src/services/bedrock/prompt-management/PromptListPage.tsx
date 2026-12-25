import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { HowItWorks, type HowItWorksStep } from '../components/HowItWorks';
import { CreatePromptModal } from './CreatePromptModal';
import { DeletePromptModal } from './DeletePromptModal';
import { promptPaths } from './prompt-paths';
import { usePrompts } from './prompt-queries';
import type { PromptSummary } from './prompt-types';

const STEPS: readonly HowItWorksStep[] = [
  {
    title: 'Create a prompt',
    description:
      'Prompts are a specific set of inputs that guide FMs on Amazon Bedrock to generate an appropriate response or output for a given task or instruction. You can optimize the prompt for specific use cases and models.',
  },
  {
    title: 'Test the prompt',
    description:
      'Test the prompt by inputting sample values for your variables and running it in the test window.',
  },
  {
    title: 'Use the prompt',
    description:
      "When you're satisfied with your prompt and its configurations, create a snapshot of it by publishing a version of it. You can deploy your prompt to production by including it in a flow and setting up your application to invoke the flow.",
  },
];

const COLUMNS: TableProps.ColumnDefinition<PromptSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (prompt) => <RouterLink href={promptPaths.prompt(prompt.id)}>{prompt.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (prompt) => prompt.description ?? EMPTY_VALUE,
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: (prompt) => formatDateTime(prompt.updatedAt),
    sortingField: 'updatedAt',
  },
];

/** Prompt Management, from 31-prompt-management.html and 32-create-prompt.html. */
export function PromptListPage() {
  const navigate = useNavigate();
  const query = usePrompts();
  const [isCreating, setIsCreating] = useState(false);
  const [deleting, setDeleting] = useState<PromptSummary | null>(null);

  function openBuilder(prompt: PromptSummary | undefined): void {
    if (prompt) navigate(promptPaths.builder(prompt.id));
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Prompt Management" />}>
          Prompt Management
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks steps={STEPS} />
        <ResourceTable
          title="Prompts"
          variant="container"
          query={query}
          columnDefinitions={COLUMNS}
          getKey={(prompt) => prompt.id}
          getName={(prompt) => prompt.name}
          getSearchTexts={(prompt) => [prompt.name, prompt.id, prompt.description ?? '']}
          emptyTitle="No prompts"
          emptyDescription="No prompts to display"
          emptyAction={<Button onClick={() => setIsCreating(true)}>Create prompt</Button>}
          isSelectable
          defaultSorting={{ columnId: 'updatedAt', isDescending: true }}
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
                Delete
              </Button>
              <Button disabled={!selected} onClick={() => openBuilder(selected)}>
                Edit
              </Button>
              <Button variant="primary" onClick={() => setIsCreating(true)}>
                Create prompt
              </Button>
            </SpaceBetween>
          )}
        />
      </SpaceBetween>
      {isCreating && <CreatePromptModal onDismiss={() => setIsCreating(false)} />}
      {deleting && <DeletePromptModal prompt={deleting} onDismiss={() => setDeleting(null)} />}
    </ContentLayout>
  );
}
