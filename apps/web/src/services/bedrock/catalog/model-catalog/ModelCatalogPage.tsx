import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Cards, { type CardsProps } from '@cloudscape-design/components/cards';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Popover from '@cloudscape-design/components/popover';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { useModelOptions } from '../../bedrock-queries';
import type { FoundationModel, SystemInferenceProfile } from '../../bedrock-types';
import { profilesForModel } from '../../components/model-selection';
import { formatLifecycleStatus, formatModalities } from '../catalog-format';
import { catalogPaths } from '../catalog-paths';
import { useFoundationModels } from '../catalog-queries';
import {
  applyFilters,
  buildFacets,
  type CatalogFilters,
  hasFilters,
  matchesModelText,
  NO_FILTERS,
} from './model-catalog-filters';
import { ModelCatalogFilters } from './ModelCatalogFilters';
import { matchCountText } from '../../../../utils/match-count';

type CatalogView = 'grid' | 'table';

/** The console shows 30 models per page. */
const PAGE_SIZE = 30;

// The console's text without the Marketplace sentences: Playground has no Marketplace
const DESCRIPTION =
  'Discover Bedrock serverless models that best fit your use case. To get started using a serverless model, select it from the model catalog and open it in the playground.';

const CARDS_PER_ROW: CardsProps.CardsLayout[] = [
  { cards: 1 },
  { minWidth: 600, cards: 2 },
  { minWidth: 960, cards: 3 },
];

function CrossRegionInference({ profiles }: { profiles: SystemInferenceProfile[] }) {
  return (
    <Popover
      header="Cross-region inference"
      size="medium"
      content={
        <SpaceBetween size="xs">
          {profiles.map((profile) => (
            <div key={profile.id}>
              <Box variant="awsui-key-label">{profile.name}</Box>
              <Box variant="code">{profile.id}</Box>
            </div>
          ))}
        </SpaceBetween>
      }
    >
      <Box fontSize="body-s">Cross-region inference</Box>
    </Popover>
  );
}

function ModelNameLink({ model }: { model: FoundationModel }) {
  return <RouterLink href={catalogPaths.modelDetails(model.modelId)}>{model.modelName}</RouterLink>;
}

function modalitySummary(model: FoundationModel): string {
  return `Input: ${formatModalities(model.inputModalities)} | Output: ${formatModalities(model.outputModalities)}`;
}

const TABLE_COLUMNS: TableProps.ColumnDefinition<FoundationModel>[] = [
  {
    id: 'modelName',
    header: 'Model name',
    cell: (model) => <ModelNameLink model={model} />,
    sortingField: 'modelName',
    isRowHeader: true,
  },
  {
    id: 'provider',
    header: 'Provider',
    cell: (model) => model.providerName,
    sortingField: 'providerName',
  },
  { id: 'modelId', header: 'Model ID', cell: (model) => model.modelId, sortingField: 'modelId' },
  {
    id: 'inputModalities',
    header: 'Input modalities',
    cell: (model) => formatModalities(model.inputModalities),
  },
  {
    id: 'outputModalities',
    header: 'Output modalities',
    cell: (model) => formatModalities(model.outputModalities),
  },
  {
    id: 'lifecycleStatus',
    header: 'Lifecycle status',
    cell: (model) => formatLifecycleStatus(model.lifecycleStatus),
  },
];

/**
 * The console's serverless model catalog: the Filters panel, "Find models", 30 models per page
 * and the grid or table view. Left out: the Bedrock Marketplace tab, the "Submit use case
 * details" banner, Spotlight and the "Recently released" sort (the emulator has no dates).
 */
export function ModelCatalogPage() {
  const { data: models, error, isPending, refetch } = useFoundationModels();
  const { data: modelOptions } = useModelOptions();
  const [view, setView] = useState<CatalogView>('grid');
  const [filters, setFilters] = useState<CatalogFilters>(NO_FILTERS);

  const allModels = useMemo(() => models ?? [], [models]);
  const facets = useMemo(() => buildFacets(allModels), [allModels]);
  const checkedModels = useMemo(() => applyFilters(allModels, filters), [allModels, filters]);
  const profiles = modelOptions?.inferenceProfiles ?? [];

  function clearFilters(): void {
    setFilters(NO_FILTERS);
    actions.setFiltering('');
  }

  const noMatches = (
    <EmptyState
      title="No matches"
      description="No models match the filters."
      action={<Button onClick={clearFilters}>Clear filters</Button>}
    />
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(checkedModels, {
      filtering: {
        filteringFunction: matchesModelText,
        empty:
          allModels.length > 0 ? (
            noMatches
          ) : (
            <EmptyState title="No models" description="The emulator's model catalog is empty." />
          ),
        noMatch: noMatches,
      },
      pagination: { pageSize: PAGE_SIZE },
      sorting: {},
    });

  function changeFilters(next: CatalogFilters): void {
    setFilters(next);
    actions.setCurrentPage(1);
  }

  const filter = (
    <TextFilter
      {...filterProps}
      filteringPlaceholder="Find models"
      filteringAriaLabel="Find models"
      countText={
        hasFilters(filters) || filterProps.filteringText
          ? matchCountText(filteredItemsCount)
          : undefined
      }
    />
  );
  const pagination = <Pagination {...paginationProps} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          counter={models ? `(${models.length})` : undefined}
          description={DESCRIPTION}
          actions={
            <SegmentedControl
              selectedId={view}
              onChange={({ detail }) => setView(detail.selectedId as CatalogView)}
              label="View"
              options={[
                { id: 'grid', iconName: 'grid-view', iconAlt: 'grid view' },
                { id: 'table', iconName: 'list-view', iconAlt: 'table view' },
              ]}
            />
          }
        >
          Model catalog
        </Header>
      }
    >
      <SpaceBetween size="m">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="models" onRetry={() => void refetch()} />
        )}
        <Grid
          gridDefinition={[{ colspan: { default: 12, m: 3 } }, { colspan: { default: 12, m: 9 } }]}
        >
          <ModelCatalogFilters facets={facets} filters={filters} onChange={changeFilters} />
          {view === 'grid' ? (
            <Cards
              items={items}
              empty={collectionProps.empty}
              trackBy="modelId"
              loading={isPending}
              loadingText="Loading models"
              cardsPerRow={CARDS_PER_ROW}
              ariaLabels={{
                cardsLabel: 'Serverless models',
                itemSelectionLabel: (_selection, model) => model.modelName,
                selectionGroupLabel: 'Models',
              }}
              filter={filter}
              pagination={pagination}
              cardDefinition={{
                header: (model) => (
                  <div>
                    <ModelNameLink model={model} />
                    <Box variant="p" color="text-body-secondary">
                      By {model.providerName}
                    </Box>
                  </div>
                ),
                sections: [
                  // The console shows a description and a version here, which the emulator's
                  // catalog does not return; the id tells same-named versions apart
                  {
                    id: 'modelId',
                    content: (model) => (
                      <Box fontSize="body-s" color="text-body-secondary">
                        {model.modelId}
                      </Box>
                    ),
                  },
                  { id: 'modalities', content: modalitySummary },
                  {
                    id: 'inference',
                    content: (model) => {
                      const modelProfiles = profilesForModel(model, profiles);
                      return (
                        <SpaceBetween direction="horizontal" size="m">
                          <Box fontSize="body-s">Serverless</Box>
                          {modelProfiles.length > 0 && (
                            <CrossRegionInference profiles={modelProfiles} />
                          )}
                        </SpaceBetween>
                      );
                    },
                  },
                ],
              }}
            />
          ) : (
            <Table
              {...collectionProps}
              items={items}
              columnDefinitions={TABLE_COLUMNS}
              trackBy="modelId"
              loading={isPending}
              loadingText="Loading models"
              wrapLines
              ariaLabels={{ tableLabel: 'Serverless models' }}
              filter={filter}
              pagination={pagination}
            />
          )}
        </Grid>
      </SpaceBetween>
    </ContentLayout>
  );
}
