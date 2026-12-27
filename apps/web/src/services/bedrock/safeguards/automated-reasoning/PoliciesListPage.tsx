import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextContent from '@cloudscape-design/components/text-content';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { safeguardsPaths } from '../safeguards-paths';
import { usePolicies } from '../safeguards-queries';
import type { PolicySummary } from '../safeguards-types';
import { CreatePolicyMenu } from './CreatePolicyMenu';
import { DeletePolicyModal } from './DeletePolicyModal';
import { sampleBuild, samplePolicy } from './sample-policy';
import { useCreatePolicyWithBuild } from './use-create-policy-with-build';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const OVERVIEW_COLUMNS = [
  {
    title: 'Generate a policy from a source document',
    text: 'The first step is to import a document and let Automated Reasoning checks do the heavy-lifting to generate a policy. Automated Reasoning checks will identify key concepts in the document and extract the rules it defines.',
  },
  {
    title: 'Test policy and refine your policy',
    text: 'Use the console UI to explore and update the key concepts of Automated Reasoning checks identified in the document and the rules it generated. You can use the playground to validate content just like a user of your application would.',
  },
  {
    title: 'Use in your application',
    text: "Associate your policies with a Bedrock Guardrail to receive Automated Reasoning check's validation output from your guardrails API calls.",
  },
];

const COLUMNS: TableProps.ColumnDefinition<PolicySummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (policy) => (
      <RouterLink href={safeguardsPaths.policy(policy.id)}>{policy.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (policy) => policy.description ?? EMPTY_VALUE,
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: (policy) => formatDateTime(policy.updatedAt),
    sortingField: 'updatedAt',
  },
];

function matchesPolicy(policy: PolicySummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [policy.name, policy.id, policy.description ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

function Overview() {
  return (
    <ExpandableSection variant="container" defaultExpanded headerText="Overview">
      <ColumnLayout columns={3} variant="text-grid">
        {OVERVIEW_COLUMNS.map((column) => (
          <TextContent key={column.title}>
            <h4>{column.title}</h4>
            <p>{column.text}</p>
          </TextContent>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}

/** Automated Reasoning policies, from 27-automated-reasoning-policies.html. */
export function PoliciesListPage() {
  const navigate = useNavigate();
  const { data: policies, error, isPending, refetch } = usePolicies();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const reportError = useReportError();
  const createPolicy = useCreatePolicyWithBuild();
  const [deleting, setDeleting] = useState<PolicySummary | null>(null);

  function openCreateForm(): void {
    navigate(safeguardsPaths.createPolicy);
  }

  async function createSample(): Promise<void> {
    try {
      await createPolicy.create(
        samplePolicy((policies ?? []).map(({ name }) => name)),
        sampleBuild(),
      );
    } catch (creationError) {
      reportError(creationError as ApiError, 'Failed to create the sample policy');
    }
  }

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(policies ?? [], {
      filtering: {
        filteringFunction: matchesPolicy,
        empty: (
          <EmptyState
            title="No policies"
            description="There are currently no policy resources."
            action={
              <SpaceBetween size="xs" alignItems="center">
                <DoubleClickGuard>
                  <Button loading={createPolicy.isPending} onClick={() => void createSample()}>
                    Create sample policy
                  </Button>
                </DoubleClickGuard>
                <Button variant="link" onClick={openCreateForm}>
                  Create from source content
                </Button>
              </SpaceBetween>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No policy matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'updatedAt' }, isDescending: true },
      },
      pagination: { pageSize },
      selection: { trackBy: 'id' },
    });

  const [selected] = selectedRows(policies, collectionProps.selectedItems, ({ id }) => id);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Create and manage policies that encapsulate the rules of a knowledge domain into a structured format. These policies can be used with Automated Reasoning checks in Amazon Bedrock Guardrails to ensure foundational models content is factually accurate."
        >
          Automated Reasoning
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Overview />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="policies"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={COLUMNS}
          selectionType="single"
          trackBy="id"
          loading={isPending}
          loadingText="Loading policies"
          resizableColumns
          ariaLabels={{
            selectionGroupLabel: 'Policy selection',
            itemSelectionLabel: (_selection, policy) => `Select ${policy.name}`,
            tableLabel: 'Policies',
          }}
          header={
            <Header
              counter={`(${policies?.length ?? 0})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!selected}
                    onClick={() => selected && navigate(safeguardsPaths.policy(selected.id))}
                  >
                    View
                  </Button>
                  <Button
                    disabled={!selected}
                    onClick={() => selected && navigate(safeguardsPaths.editPolicy(selected.id))}
                  >
                    Edit
                  </Button>
                  <Button disabled={!selected} onClick={() => selected && setDeleting(selected)}>
                    Delete
                  </Button>
                  <CreatePolicyMenu
                    onCreate={openCreateForm}
                    onCreateSample={() => void createSample()}
                    isCreatingSample={createPolicy.isPending}
                  />
                </SpaceBetween>
              }
            >
              Policies
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find policies"
              filteringAriaLabel="Find policies"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="policies"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {deleting && (
        <DeletePolicyModal
          policy={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
