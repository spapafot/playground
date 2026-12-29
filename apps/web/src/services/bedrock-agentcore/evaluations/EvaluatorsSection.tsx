import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { SubSection } from '../components/SubSection';
import { formatOptional } from '../identity-memory/identity-memory-format';
import {
  builtInDescription,
  EVALUATOR_CATEGORIES,
  evaluatorCategory,
  formatEvaluatorName,
  formatEvaluatorType,
  isBuiltIn,
  isChanging,
  isDeletedEvaluator,
} from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluators } from './evaluations-queries';
import type { EvaluatorSummary } from './evaluations-types';

interface SelectionProps {
  value: readonly string[];
  onChange: (evaluatorIds: string[]) => void;
}

const withCount = (header: string, count: number) => `${header} (${count} selected)`;

function toggled(value: readonly string[], id: string, isSelected: boolean): string[] {
  return isSelected ? [...value, id] : value.filter((other) => other !== id);
}

function EvaluatorCheckboxes({
  evaluators,
  value,
  onChange,
}: SelectionProps & {
  evaluators: readonly { id: string; label: string; description?: string }[];
}) {
  return (
    <ColumnLayout columns={2}>
      {evaluators.map(({ id, label, description }) => (
        <Checkbox
          key={id}
          checked={value.includes(id)}
          description={description}
          onChange={({ detail }) => onChange(toggled(value, id, detail.checked))}
        >
          {label}
        </Checkbox>
      ))}
    </ColumnLayout>
  );
}

function BuiltInEvaluators({
  evaluators,
  value,
  onChange,
}: SelectionProps & { evaluators: readonly EvaluatorSummary[] }) {
  const isSelected = ({ id }: EvaluatorSummary) => value.includes(id);
  return (
    <SubSection
      header={withCount('AWS AgentCore built-in evaluators', evaluators.filter(isSelected).length)}
      description="Built-in evaluators use predefined prompt templates and models that have been optimized for common evaluation scenarios."
    >
      <SpaceBetween size="m">
        {EVALUATOR_CATEGORIES.map((category) => {
          const ofCategory = evaluators
            .filter((item) => evaluatorCategory(item) === category)
            .sort((first, second) => first.name.localeCompare(second.name));
          if (ofCategory.length === 0) return null;
          return (
            <SubSection
              key={category}
              header={withCount(category, ofCategory.filter(isSelected).length)}
            >
              <EvaluatorCheckboxes
                value={value}
                onChange={onChange}
                evaluators={ofCategory.map((evaluator) => ({
                  id: evaluator.id,
                  label: formatEvaluatorName(evaluator.name),
                  description: builtInDescription(evaluator),
                }))}
              />
            </SubSection>
          );
        })}
      </SpaceBetween>
    </SubSection>
  );
}

const COLUMNS: TableProps.ColumnDefinition<EvaluatorSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => formatEvaluatorType(type),
    sortingField: 'type',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatOptional(description),
    sortingField: 'description',
  },
];

function CustomEvaluators({
  evaluators,
  value,
  onChange,
}: SelectionProps & { evaluators: readonly EvaluatorSummary[] }) {
  const { items, filterProps, filteredItemsCount, paginationProps, collectionProps } =
    useCollection(evaluators, {
      filtering: { empty: 'No evaluators available', noMatch: 'No matches' },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    });
  const selected = evaluators.filter(({ id }) => value.includes(id));
  const listedIds = evaluators.map(({ id }) => id);
  return (
    <SubSection header={withCount('Custom evaluators', selected.length)}>
      <SpaceBetween size="s">
        <Box variant="small" color="text-body-secondary">
          Select an existing custom evaluator or create a new{' '}
          <Link
            external
            variant="primary"
            fontSize="inherit"
            href={evaluationPaths.createEvaluator}
          >
            custom evaluator
          </Link>
        </Box>
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={COLUMNS}
          trackBy="id"
          variant="embedded"
          selectionType="multi"
          selectedItems={selected}
          onSelectionChange={({ detail }) =>
            onChange([
              ...value.filter((id) => !listedIds.includes(id)),
              ...detail.selectedItems.map(({ id }) => id),
            ])
          }
          ariaLabels={{
            tableLabel: 'Custom evaluators',
            selectionGroupLabel: 'Custom evaluators',
            allItemsSelectionLabel: () => 'Select all custom evaluators',
            itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
          }}
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find evaluators"
              filteringAriaLabel="Find evaluators"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
        />
      </SpaceBetween>
    </SubSection>
  );
}

/** "Select evaluators": the built-in evaluators in their categories, then those of the user. */
export function EvaluatorsSection({
  value,
  onChange,
  errorText,
}: SelectionProps & { errorText: string | undefined }) {
  const { data, error, refetch } = useEvaluators();
  // One that is not listed stays on the form after it is taken away, so it can come back
  const [initialIds] = useState(value);

  function renderEvaluators(): ReactNode {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="evaluators"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!data) return <LoadingState text="Loading evaluators" />;
    const custom = data.filter(
      (evaluator) =>
        !isBuiltIn(evaluator) && (!isChanging(evaluator) || value.includes(evaluator.id)),
    );
    const unlistedIds = [...new Set([...initialIds, ...value])].filter(
      (id) => !data.some((evaluator) => evaluator.id === id),
    );
    return (
      <SpaceBetween size="l">
        <BuiltInEvaluators evaluators={data.filter(isBuiltIn)} value={value} onChange={onChange} />
        <CustomEvaluators evaluators={custom} value={value} onChange={onChange} />
        {unlistedIds.length > 0 && (
          <SubSection
            header={withCount(
              'Other evaluators of this configuration',
              unlistedIds.filter((id) => value.includes(id)).length,
            )}
          >
            <EvaluatorCheckboxes
              value={value}
              onChange={onChange}
              evaluators={unlistedIds.map((id) => ({
                id,
                label: isDeletedEvaluator(id, data) ? `${id} (deleted)` : id,
              }))}
            />
          </SubSection>
        )}
      </SpaceBetween>
    );
  }

  return (
    <CollapsibleSection
      header={withCount('Select evaluators', value.length)}
      description="Select one or more AWS AgentCore built-in or custom evaluators to add to this configuration."
      hasError={Boolean(errorText)}
    >
      <FormField errorText={errorText} stretch>
        {renderEvaluators()}
      </FormField>
    </CollapsibleSection>
  );
}
