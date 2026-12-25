import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Divider from '@cloudscape-design/components/divider';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tiles from '@cloudscape-design/components/tiles';
import { useId, type FormEvent } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { SortKeyCondition, TableDetail } from '../dynamodb-types';
import {
  FILTER_CONDITION_LABELS,
  SORT_KEY_CONDITIONS,
  type ExploreFormErrors,
  type ExploreFormValues,
  type OperationKind,
  type ProjectionMode,
} from './explore-model';
import { FilterRowsEditor } from './FilterRowsEditor';
import { getKeySchema } from './item-keys';

const TILES_GRID = [{ colspan: { default: 12, s: 8 } }];
// One column per control: BETWEEN adds a second value. Cloudscape warns when the counts differ.
const SORT_KEY_GRID = [{ colspan: 4 }, { colspan: 4 }];
const SORT_KEY_BETWEEN_GRID = [{ colspan: 4 }, { colspan: 4 }, { colspan: 4 }];

export type ExploreMode = OperationKind | 'search';

interface OperationTilesProps {
  value: ExploreMode;
  /** Search needs an active vector index. */
  isSearchAvailable: boolean;
  onChange: (mode: ExploreMode) => void;
}

/** The Scan, Query and Search tiles at the top of "Scan, query or search items". */
export function OperationTiles({ value, isSearchAvailable, onChange }: OperationTilesProps) {
  return (
    <Grid gridDefinition={TILES_GRID}>
      <Tiles
        ariaLabel="Operation type: scan, query or search items"
        columns={3}
        value={value}
        items={[
          { value: 'scan', label: 'Scan' },
          { value: 'query', label: 'Query' },
          {
            value: 'search',
            label: 'Search',
            description: isSearchAvailable ? undefined : 'Needs an active vector index.',
            disabled: !isSearchAvailable,
          },
        ]}
        onChange={({ detail }) => onChange(detail.value as ExploreMode)}
      />
    </Grid>
  );
}

const PROJECTION_OPTIONS: SelectProps.Option[] = [
  { value: 'all', label: 'All attributes' },
  { value: 'specific', label: 'Specific attributes' },
];

const SORT_KEY_CONDITION_OPTIONS: SelectProps.Option[] = SORT_KEY_CONDITIONS.map((condition) => ({
  value: condition,
  label: FILTER_CONDITION_LABELS[condition],
}));

interface ScanQueryFormProps {
  table: TableDetail;
  values: ExploreFormValues;
  errors: ExploreFormErrors;
  /** "Completed. Items returned: ..." once a run finished. */
  statusText: string | null;
  isRunning: boolean;
  onChange: (changes: Partial<ExploreFormValues>) => void;
  onRun: () => void;
  onReset: () => void;
  isSearchAvailable: boolean;
  onSearch: () => void;
}

function tableOrIndexOptions(table: TableDetail): SelectProps.Option[] {
  return [
    { value: '', label: `Table - ${table.name}` },
    ...table.indexes.map((index) => ({ value: index.name, label: `Index - ${index.name}` })),
  ];
}

function QueryKeyFields({ table, values, errors, onChange }: ScanQueryFormProps) {
  // A FormField gives its ID and its label to every control in it, but the sort key has up to three
  const sortKeyValueId = useId();
  const sortKeyValue2Id = useId();
  const { partitionKey, sortKey } = getKeySchema(table, values.indexName);
  const sortKeyCondition = values.sortKeyCondition;

  return (
    <SpaceBetween size="l">
      <FormField
        label={`${partitionKey.name} (Partition key)`}
        errorText={errors.partitionKeyValue}
      >
        <Input
          value={values.partitionKeyValue}
          placeholder="Enter partition key value"
          ariaRequired
          onChange={({ detail }) => onChange({ partitionKeyValue: detail.value })}
        />
      </FormField>
      {sortKey && (
        <FormField
          label={`${sortKey.name} (Sort key)`}
          errorText={errors.sortKeyValue ?? errors.sortKeyValue2}
          stretch
        >
          <Grid
            gridDefinition={sortKeyCondition === 'BETWEEN' ? SORT_KEY_BETWEEN_GRID : SORT_KEY_GRID}
          >
            <Select
              ariaLabel="Sort key condition"
              ariaLabelledby=""
              selectedOption={{
                value: sortKeyCondition,
                label: FILTER_CONDITION_LABELS[sortKeyCondition],
              }}
              options={SORT_KEY_CONDITION_OPTIONS}
              onChange={({ detail }) =>
                onChange({ sortKeyCondition: detail.selectedOption.value as SortKeyCondition })
              }
            />
            <Input
              controlId={sortKeyValueId}
              value={values.sortKeyValue}
              placeholder="Enter sort key value"
              ariaLabel={`${sortKey.name} (Sort key) value`}
              onChange={({ detail }) => onChange({ sortKeyValue: detail.value })}
            />
            {sortKeyCondition === 'BETWEEN' && (
              <Input
                controlId={sortKeyValue2Id}
                value={values.sortKeyValue2}
                placeholder="Enter sort key value"
                ariaLabel={`${sortKey.name} (Sort key) second value`}
                onChange={({ detail }) => onChange({ sortKeyValue2: detail.value })}
              />
            )}
          </Grid>
        </FormField>
      )}
      <Checkbox
        checked={values.sortDescending}
        onChange={({ detail }) => onChange({ sortDescending: detail.checked })}
      >
        Sort descending
      </Checkbox>
    </SpaceBetween>
  );
}

/** The "Scan, query or search items" section of Explore items. */
export function ScanQueryForm(props: ScanQueryFormProps) {
  const { table, values, errors, statusText, isRunning, onChange, onRun, onReset } = props;
  const indexOptions = tableOrIndexOptions(table);
  const selectedIndexOption =
    indexOptions.find((option) => option.value === (values.indexName ?? '')) ?? indexOptions[0];
  const selectedProjection =
    PROJECTION_OPTIONS.find((option) => option.value === values.projection) ?? null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    onRun();
  }

  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Scan, query or search items"
      headerInfo={<InfoLink topic="Scan, query or search items" />}
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="l">
          <OperationTiles
            value={values.operation}
            isSearchAvailable={props.isSearchAvailable}
            onChange={(mode) =>
              mode === 'search' ? props.onSearch() : onChange({ operation: mode })
            }
          />
          <FormField label="Select a table or index">
            <Select
              selectedOption={selectedIndexOption ?? null}
              options={indexOptions}
              onChange={({ detail }) =>
                onChange({ indexName: detail.selectedOption.value || null })
              }
            />
          </FormField>
          <FormField label="Select attribute projection">
            <Select
              selectedOption={selectedProjection}
              options={PROJECTION_OPTIONS}
              onChange={({ detail }) =>
                onChange({ projection: detail.selectedOption.value as ProjectionMode })
              }
            />
          </FormField>
          {values.projection === 'specific' && (
            <FormField label="Attribute names" errorText={errors.attributeNames}>
              <Input
                value={values.attributeNames}
                placeholder="Enter attribute names separated by commas"
                onChange={({ detail }) => onChange({ attributeNames: detail.value })}
              />
            </FormField>
          )}
          {values.operation === 'query' && <QueryKeyFields {...props} />}
          <Divider />
          <ExpandableSection
            variant="footer"
            headerText={
              <>
                Filters <i>- optional</i>
              </>
            }
          >
            <FilterRowsEditor
              rows={values.filters}
              errors={errors.filters}
              onChange={(filters) => onChange({ filters })}
            />
          </ExpandableSection>
          <Divider />
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <Button variant="primary" loading={isRunning}>
              Run
            </Button>
            <Button variant="link" formAction="none" onClick={onReset}>
              Reset
            </Button>
            {statusText && (
              <Box padding={{ left: 's' }}>
                <StatusIndicator type="success">{statusText}</StatusIndicator>
              </Box>
            )}
          </SpaceBetween>
        </SpaceBetween>
      </form>
    </ExpandableSection>
  );
}
