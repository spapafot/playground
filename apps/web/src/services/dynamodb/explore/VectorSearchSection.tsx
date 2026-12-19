import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Divider from '@cloudscape-design/components/divider';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { dynamodbApi } from '../dynamodb-api';
import type { TableDetail, VectorSearchInput, VectorSearchResult } from '../dynamodb-types';
import { formatDistanceFunction } from '../indexes/IndexFormFields';
import { buildItemColumns, formatCellValue } from './item-display';
import { getTableKeySchema } from './item-keys';
import { OperationTiles, type ExploreMode } from './ScanQueryForm';
import {
  DEFAULT_TOP_K,
  MAX_TOP_K,
  toVectorSearchInput,
  validateVectorSearch,
  type VectorSearchDraft,
} from './vector-search-form';

const VECTOR_ROWS = 3;

interface VectorSearchSectionProps {
  table: TableDetail;
  onModeChange: (mode: ExploreMode) => void;
}

function ResultsTable({ table, results }: { table: TableDetail; results: VectorSearchResult[] }) {
  const items = results.map((result) => result.item);
  const columns = buildItemColumns(items, [getTableKeySchema(table)]);
  return (
    <Table<VectorSearchResult>
      variant="container"
      items={results}
      ariaLabels={{ tableLabel: 'Search results' }}
      header={<Header counter={`(${results.length})`}>Search results</Header>}
      columnDefinitions={[
        {
          id: 'score',
          header: 'Score',
          cell: (result) => (result.score === null ? EMPTY_VALUE : String(result.score)),
        },
        ...columns.map((column) => ({
          id: column.attributeName,
          header: column.attributeName,
          cell: (result: VectorSearchResult) => formatCellValue(result.item[column.attributeName]),
          isRowHeader: column.attributeName === table.partitionKey.name,
        })),
      ]}
      empty={<Box textAlign="center">No items matched the search vector.</Box>}
    />
  );
}

/**
 * Built without a capture: the Search tile of Explore items, which finds the items whose
 * vectors are closest to a search vector. Results hold the keys and projected attributes.
 */
export function VectorSearchSection({ table, onModeChange }: VectorSearchSectionProps) {
  const activeIndexes = table.vectorIndexes.filter((index) => index.status === 'ACTIVE');
  const [draft, setDraft] = useState<VectorSearchDraft>({
    indexName: activeIndexes[0]?.name ?? '',
    vector: '',
    topK: String(DEFAULT_TOP_K),
  });
  const [hasRun, setHasRun] = useState(false);
  const search = useMutation<VectorSearchResult[], ApiError, VectorSearchInput>({
    mutationFn: (input) => dynamodbApi.vectorSearch(table.name, input),
  });
  const index = activeIndexes.find((candidate) => candidate.name === draft.indexName);
  const errors = hasRun ? validateVectorSearch(draft, index) : {};

  function change(changes: Partial<VectorSearchDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasRun(true);
    const validation = validateVectorSearch(draft, index);
    if (!index || validation.vector || validation.topK) {
      return;
    }
    search.mutate(toVectorSearchInput(draft));
  }

  return (
    <SpaceBetween size="l">
      <ExpandableSection
        variant="container"
        defaultExpanded
        headerText="Scan, query or search items"
        headerInfo={<InfoLink topic="Scan, query or search items" />}
      >
        <form onSubmit={submit} noValidate>
          <SpaceBetween size="l">
            <OperationTiles value="search" isSearchAvailable onChange={onModeChange} />
            <FormField
              label="Vector index"
              description={
                index
                  ? `${index.vectorAttribute}, ${index.dimensions} dimensions, ${formatDistanceFunction(index.distanceFunction)}`
                  : undefined
              }
            >
              <Select
                ariaLabel="Vector index"
                selectedOption={index ? { label: index.name, value: index.name } : null}
                options={activeIndexes.map((candidate) => ({
                  label: candidate.name,
                  value: candidate.name,
                }))}
                onChange={({ detail }) => change({ indexName: detail.selectedOption.value ?? '' })}
              />
            </FormField>
            <FormField
              label="Search vector"
              constraintText="A JSON array of numbers, such as [0.1, 0.2, 0.3]."
              errorText={errors.vector}
              stretch
            >
              <Textarea
                value={draft.vector}
                rows={VECTOR_ROWS}
                spellcheck={false}
                placeholder="[0.1, 0.2, 0.3]"
                ariaLabel="Search vector"
                onChange={({ detail }) => change({ vector: detail.value })}
              />
            </FormField>
            <FormField
              label="Number of results"
              constraintText={`From 1 to ${MAX_TOP_K}.`}
              errorText={errors.topK}
            >
              <Input
                type="number"
                inputMode="numeric"
                value={draft.topK}
                ariaLabel="Number of results"
                onChange={({ detail }) => change({ topK: detail.value })}
              />
            </FormField>
            <Divider />
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <Button variant="primary" loading={search.isPending}>
                Run
              </Button>
              {search.data && !search.isPending && (
                <StatusIndicator type="success">{`Completed. Items returned: ${search.data.length}.`}</StatusIndicator>
              )}
            </SpaceBetween>
          </SpaceBetween>
        </form>
      </ExpandableSection>
      {search.error && (
        <ResourceErrorAlert
          error={search.error}
          resourceLabel="search results"
          onRetry={() => search.reset()}
        />
      )}
      {search.data && <ResultsTable table={table} results={search.data} />}
    </SpaceBetween>
  );
}
