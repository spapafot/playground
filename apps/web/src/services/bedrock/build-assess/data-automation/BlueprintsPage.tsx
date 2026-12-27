import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatUtcOffset } from '../build-assess-format';
import { buildAssessPaths, createProjectWithBlueprints } from '../build-assess-paths';
import { useBlueprints } from '../build-assess-queries';
import type { BlueprintSummary } from '../build-assess-types';
import { AddToProjectModal } from './AddToProjectModal';
import { DeleteBlueprintsModal } from './DeleteBlueprintsModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'blueprints';
const ADD_TO_EXISTING = 'existing';
const ADD_TO_NEW = 'new';

function blueprintColumns(): TableProps.ColumnDefinition<BlueprintSummary>[] {
  return [
    {
      id: 'name',
      width: 280,
      header: 'Name',
      cell: (blueprint) => (
        <RouterLink href={buildAssessPaths.blueprint(blueprint.arn)}>{blueprint.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'type',
      width: 130,
      header: 'Modality',
      cell: (blueprint) => blueprint.type ?? EMPTY_VALUE,
      sortingField: 'type',
    },
    {
      id: 'description',
      width: 260,
      header: 'Description',
      cell: (blueprint) => blueprint.description ?? EMPTY_VALUE,
    },
    { id: 'id', width: 260, header: 'Blueprint Id', cell: (blueprint) => blueprint.id },
    {
      id: 'className',
      width: 180,
      header: 'Class',
      cell: (blueprint) => blueprint.className ?? EMPTY_VALUE,
      sortingField: 'className',
    },
    {
      id: 'createdAt',
      width: 280,
      header: `Created On (UTC${formatUtcOffset()})`,
      cell: (blueprint) => formatDateTime(blueprint.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

function matchesBlueprint(blueprint: BlueprintSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    blueprint.name,
    blueprint.id,
    blueprint.type ?? '',
    blueprint.description ?? '',
    blueprint.className ?? '',
  ].some((field) => field.toLowerCase().includes(searchText));
}

function BlueprintIntroduction() {
  return (
    <ExpandableSection variant="container" headerText="BDA Blueprint" defaultExpanded>
      <SpaceBetween size="s">
        <Box variant="p">
          A blueprint is the way you specify your custom output configuration for a specific asset
          type, it allows you to transit information with a format that can merge into your data
          management system schema. Bedrock offers sample blueprints or can generate a blueprint
          based on your asset to help you get started. Each blueprint is assigned a modality, and
          can only process files of their respective modalities.
        </Box>
        <Box variant="h3">Ways to use blueprint</Box>
        <ol>
          <li>Use a single blueprint - You can use blueprint independently in API.</li>
          <li>
            Add blueprint(s) in a BDA Project as a custom output configuration. It can streamline
            your workflow with standard output or to group multiple blueprints into a set.
          </li>
        </ol>
      </SpaceBetween>
    </ExpandableSection>
  );
}

/**
 * The console's "Custom output setup" with only its Custom blueprints tab: the emulator has no
 * sample blueprints (see docs/screens/bedrock-build-assess.md).
 */
export function BlueprintsPage() {
  const { data: blueprints, error, isPending, isFetching, refetch } = useBlueprints();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isAdding, setIsAdding] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingBlueprints, setDeletingBlueprints] = useState<readonly BlueprintSummary[]>([]);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(blueprints ?? [], {
      filtering: {
        filteringFunction: matchesBlueprint,
        empty: (
          <Box textAlign="center" color="inherit">
            <SpaceBetween size="m">
              <Box variant="strong" color="inherit">
                No custom blueprint created
              </Box>
              <Button onClick={() => navigate(buildAssessPaths.createBlueprint)}>
                Create blueprint
              </Button>
            </SpaceBetween>
          </Box>
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No blueprints match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      selection: { trackBy: 'arn', keepSelection: true },
    });
  const selected = selectedRows(blueprints, collectionProps.selectedItems, ({ arn }) => arn);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Custom output setup" />}
          description="Custom output gives you the flexibility to define extractions customized to your data schema requirements. These extractions are not typically offered in the standard extractions. To configure custom output, you need to add a BDA blueprint into a BDA Project as a custom output configuration."
          actions={
            <Button variant="primary" onClick={() => navigate(buildAssessPaths.createBlueprint)}>
              Create blueprint
            </Button>
          }
        >
          Custom output setup
        </Header>
      }
    >
      <SpaceBetween size="l">
        <BlueprintIntroduction />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="blueprints"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={blueprintColumns()}
          variant="container"
          resizableColumns
          selectionType="multi"
          trackBy="arn"
          loading={isPending}
          loadingText="Loading blueprints"
          ariaLabels={{
            selectionGroupLabel: 'Blueprint selection',
            allItemsSelectionLabel: () => 'Select all blueprints',
            itemSelectionLabel: (_selection, blueprint) => `Select ${blueprint.name}`,
            tableLabel: 'Your blueprints',
          }}
          header={
            <Header
              counter={`(${blueprints?.length ?? 0})`}
              description="Blueprints created or edited by you."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh blueprints"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <ButtonDropdown
                    disabled={selected.length === 0}
                    items={[
                      { id: ADD_TO_EXISTING, text: 'Add to an existing project' },
                      { id: ADD_TO_NEW, text: 'Add to a new project' },
                    ]}
                    onItemClick={({ detail }) => {
                      if (detail.id === ADD_TO_NEW) {
                        navigate(createProjectWithBlueprints(selected.map((item) => item.arn)));
                      } else {
                        setIsAdding(true);
                      }
                    }}
                  >
                    Add to project
                  </ButtonDropdown>
                  <Button
                    disabled={selected.length === 0}
                    disabledReason="No blueprint selected"
                    onClick={() => setDeletingBlueprints(selected)}
                  >
                    Delete
                  </Button>
                </SpaceBetween>
              }
            >
              Your blueprints
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find blueprints"
              filteringAriaLabel="Find blueprints"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={
            <Pagination
              {...paginationProps}
              ariaLabels={{
                nextPageLabel: 'Next page',
                previousPageLabel: 'Previous page',
                pageLabel: (pageNumber) => `Page ${pageNumber}`,
              }}
            />
          }
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel={RESOURCE_LABEL}
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {deletingBlueprints.length > 0 && (
        <DeleteBlueprintsModal
          blueprints={deletingBlueprints}
          onDismiss={() => setDeletingBlueprints([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
      {isAdding && selected.length > 0 && (
        <AddToProjectModal
          blueprints={selected}
          onDismiss={() => setIsAdding(false)}
          onAdded={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
