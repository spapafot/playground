import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { FormPanel } from '../components/FormPanel';
import { instanceTypesError, MAX_INSTANCE_TYPES } from './capacity-form';
import type { OperatingSystem } from './capacity-types';
import {
  type InstanceType,
  matchingInstanceTypes,
  useInstanceTypes,
} from './instance-type-options';

const PAGE_SIZE = 10;
const MIB_PER_GIB = 1024;

const memoryMib = ({ memoryGiB }: InstanceType) =>
  memoryGiB === null ? null : memoryGiB * MIB_PER_GIB;

const COLUMNS: TableProps.ColumnDefinition<InstanceType>[] = [
  {
    id: 'instanceType',
    header: 'Instance type',
    cell: ({ instanceType }) => instanceType,
    sortingField: 'instanceType',
    isRowHeader: true,
  },
  {
    id: 'vcpus',
    header: 'CPU (vCPU)',
    cell: ({ vcpus }) => vcpus ?? EMPTY_VALUE,
    sortingField: 'vcpus',
  },
  {
    id: 'memory',
    header: 'Memory (MiB)',
    cell: (type) => memoryMib(type) ?? EMPTY_VALUE,
    sortingField: 'memoryGiB',
  },
  {
    id: 'architecture',
    header: 'Architecture',
    cell: ({ architecture }) => architecture ?? EMPTY_VALUE,
    sortingField: 'architecture',
  },
  {
    id: 'networkPerformance',
    header: 'Network performance',
    cell: ({ networkPerformance }) => networkPerformance ?? EMPTY_VALUE,
    sortingField: 'networkPerformance',
  },
];

interface ChooseInstanceTypesPanelProps {
  operatingSystem: OperatingSystem;
  value: readonly string[];
  onChoose: (instanceTypes: string[]) => void;
  onDismiss: () => void;
}

/** The panel "Choose instance types", with the types that run the operating system. */
export function ChooseInstanceTypesPanel({
  operatingSystem,
  value,
  onChoose,
  onDismiss,
}: ChooseInstanceTypesPanelProps) {
  const { data, isPending, error } = useInstanceTypes();
  const [chosen, setChosen] = useState<readonly string[]>(value);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const types = useMemo(
    () => matchingInstanceTypes(data ?? [], operatingSystem),
    [data, operatingSystem],
  );
  const listed = new Set(types.map(({ instanceType }) => instanceType));
  const { items, filterProps, filteredItemsCount, paginationProps, collectionProps } =
    useCollection(types, {
      filtering: { empty: 'No instance types found', noMatch: 'No matches' },
      pagination: { pageSize: PAGE_SIZE },
      sorting: {},
    });
  const errorText = instanceTypesError(chosen);

  function save(): void {
    setHasSubmitted(true);
    if (!errorText) onChoose([...chosen]);
  }

  return (
    <FormPanel
      header="Choose instance types"
      size="medium"
      saveLabel="Choose instance types"
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box variant="small" color="text-body-secondary">
          Filter instance types by CPU, memory, architecture, and network performance.
        </Box>
        <FormField errorText={hasSubmitted ? errorText : undefined} stretch>
          <Table
            {...collectionProps}
            items={items}
            columnDefinitions={COLUMNS}
            trackBy="instanceType"
            loading={isPending}
            loadingText="Loading instance types"
            empty={error ? 'The instance types could not be loaded.' : collectionProps.empty}
            selectionType="multi"
            selectedItems={types.filter(({ instanceType }) => chosen.includes(instanceType))}
            onSelectionChange={({ detail }) =>
              // A duplicated type such as "m5.*" has no row and stays
              setChosen([
                ...chosen.filter((type) => !listed.has(type)),
                ...detail.selectedItems.map(({ instanceType }) => instanceType),
              ])
            }
            header={
              <Header
                variant="h3"
                counter={`(${chosen.length}/${types.length})`}
                description={`Choose up to ${MAX_INSTANCE_TYPES} instance types.`}
              >
                Matching instance types
              </Header>
            }
            ariaLabels={{
              tableLabel: 'Matching instance types',
              selectionGroupLabel: 'Matching instance types',
              allItemsSelectionLabel: () => 'Select all instance types of this page',
              itemSelectionLabel: (_selection, { instanceType }) => `Select ${instanceType}`,
            }}
            filter={
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Find resources"
                filteringAriaLabel="Find resources"
                countText={matchCountText(filteredItemsCount)}
              />
            }
            pagination={<Pagination {...paginationProps} />}
          />
        </FormField>
      </SpaceBetween>
    </FormPanel>
  );
}
