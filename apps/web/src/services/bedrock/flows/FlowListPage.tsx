import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { HowItWorks, type HowItWorksStep } from '../components/HowItWorks';
import { StatusCell } from '../components/StatusCell';
import { CreateFlowModal } from './CreateFlowModal';
import { DeleteFlowModal } from './DeleteFlowModals';
import { DuplicateFlowModal } from './DuplicateFlowModal';
import { flowStatusDisplay } from './flow-format';
import { flowPaths } from './flow-paths';
import { useFlows } from './flow-queries';
import type { FlowSummary } from './flow-types';

/** The console adds "in the canvas" to the first step; Playground has a form instead. */
const STEPS: readonly HowItWorksStep[] = [
  {
    title: 'Create a flow',
    description: 'Create your flow by adding, connecting, and configuring nodes.',
  },
  {
    title: 'Test the flow',
    description: 'Validate the performance of your flow using the test window.',
  },
  {
    title: 'Use the flow',
    description:
      'Use the flow in your application by pointing an alias to the version of the flow that you want the application to use.',
  },
];

const COLUMNS: TableProps.ColumnDefinition<FlowSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (flow) => <RouterLink href={flowPaths.flow(flow.id)}>{flow.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (flow) => <StatusCell status={flowStatusDisplay(flow.status)} />,
    sortingField: 'status',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (flow) => flow.description ?? EMPTY_VALUE,
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: (flow) => formatDateTime(flow.updatedAt),
    sortingField: 'updatedAt',
  },
];

/** Flows, from 29-flows.html and 30-create-flow.html. */
export function FlowListPage() {
  const query = useFlows();
  const [isCreating, setIsCreating] = useState(false);
  const [duplicating, setDuplicating] = useState<FlowSummary | null>(null);
  const [deleting, setDeleting] = useState<FlowSummary | null>(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Flows" />}
          description="Connect Amazon Bedrock Prompts, Agents, Knowledge Base, Guardrails and other AWS services to create, test and deploy user-defined generative AI workflows."
        >
          Flows
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks steps={STEPS} />
        <ResourceTable
          title="Flows"
          variant="container"
          query={query}
          columnDefinitions={COLUMNS}
          getKey={(flow) => flow.id}
          getName={(flow) => flow.name}
          getSearchTexts={(flow) => [flow.name, flow.id, flow.description ?? '']}
          emptyTitle="No flows"
          emptyDescription="No flows to display"
          emptyAction={<Button onClick={() => setIsCreating(true)}>Create flow</Button>}
          isSelectable
          defaultSorting={{ columnId: 'updatedAt', isDescending: true }}
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!selected} onClick={() => setDuplicating(selected ?? null)}>
                Duplicate
              </Button>
              <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
                Delete
              </Button>
              <Button variant="primary" onClick={() => setIsCreating(true)}>
                Create flow
              </Button>
            </SpaceBetween>
          )}
        />
      </SpaceBetween>
      {isCreating && <CreateFlowModal onDismiss={() => setIsCreating(false)} />}
      {duplicating && (
        <DuplicateFlowModal flow={duplicating} onDismiss={() => setDuplicating(null)} />
      )}
      {deleting && <DeleteFlowModal flow={deleting} onDismiss={() => setDeleting(null)} />}
    </ContentLayout>
  );
}
