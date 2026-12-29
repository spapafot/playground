import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useRef, useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { formatValue } from '../ec2-format';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useFindInstanceTypes } from '../shared/instance-types-queries';
import {
  CPU_MANUFACTURERS,
  EMPTY_FINDER_DRAFT,
  FINDER_PARAMETERS,
  gigabitsOf,
  parameterError,
  parameterInfo,
  toInstanceTypeSearch,
  type FinderDraft,
  type FinderParameterDraft,
  type FinderParameterId,
} from './finder-draft';
import { formatStorage } from './instance-type-columns';

const TITLE = 'Get advice on instance type selection';
const NO_PREFERENCE = { value: '', label: 'No preference' };
const PARAMETER_GRID = [{ colspan: 5 }, { colspan: 5 }, { colspan: 2 }];
const ADD_PARAMETER_GRID = [{ colspan: 9 }, { colspan: 3 }];
const RESULTS_PER_PAGE = 10;

function bySize(first: InstanceTypeSummary, second: InstanceTypeSummary): number {
  return (
    (first.vcpus ?? 0) - (second.vcpus ?? 0) || (first.memoryGiB ?? 0) - (second.memoryGiB ?? 0)
  );
}

const VCPUS_COLUMN: TableProps.ColumnDefinition<InstanceTypeSummary> = {
  id: 'vcpus',
  header: 'vCPUs',
  cell: (type) => formatValue(type.vcpus),
  sortingComparator: bySize,
};

const RESULT_COLUMNS: ReadonlyArray<TableProps.ColumnDefinition<InstanceTypeSummary>> = [
  {
    id: 'instanceType',
    header: 'Instance type',
    cell: (type) => type.instanceType,
    sortingComparator: (first, second) =>
      first.instanceType.localeCompare(second.instanceType, undefined, { numeric: true }),
    isRowHeader: true,
  },
  VCPUS_COLUMN,
  {
    id: 'memoryGiB',
    header: 'Memory (GiB)',
    cell: (type) => formatValue(type.memoryGiB),
    sortingField: 'memoryGiB',
  },
  {
    id: 'storageGb',
    header: 'Storage (GB)',
    cell: (type) => formatStorage(type.storageGb),
    sortingField: 'storageGb',
  },
  {
    id: 'networkPerformance',
    header: 'Network performance',
    cell: (type) => formatValue(type.networkPerformance),
    sortingComparator: (first, second) =>
      gigabitsOf(first.networkPerformance) - gigabitsOf(second.networkPerformance),
  },
];

const ARCHITECTURE_COLUMN: TableProps.ColumnDefinition<InstanceTypeSummary> = {
  id: 'architecture',
  header: 'Architecture',
  cell: (type) => formatValue(type.architecture),
  sortingField: 'architecture',
};

function ParameterField({
  parameter,
  isNew,
  showErrors,
  onChange,
  onRemove,
}: {
  parameter: FinderParameterDraft;
  /** The user just added it: the keyboard goes on in its first field. */
  isNew: boolean;
  showErrors: boolean;
  onChange: (parameter: FinderParameterDraft) => void;
  onRemove: () => void;
}) {
  const { label, isWhole, hint } = parameterInfo(parameter.id);
  const error = showErrors ? parameterError(parameter) : undefined;
  const limitInput = (side: 'min' | 'max', sideLabel: string) => (
    <Input
      type="number"
      inputMode={isWhole ? 'numeric' : 'decimal'}
      step={isWhole ? 1 : 'any'}
      placeholder={sideLabel}
      ariaLabel={`${label} ${sideLabel.toLowerCase()}`}
      invalid={Boolean(error)}
      autoFocus={isNew && side === 'min'}
      value={parameter[side]}
      onChange={({ detail }) => onChange({ ...parameter, [side]: detail.value })}
    />
  );
  return (
    <FormField label={label} constraintText={hint} errorText={error} stretch>
      <Grid gridDefinition={PARAMETER_GRID}>
        {limitInput('min', 'Minimum')}
        {limitInput('max', 'Maximum')}
        <Button variant="icon" iconName="close" ariaLabel={`Remove ${label}`} onClick={onRemove} />
      </Grid>
    </FormField>
  );
}

function FinderFields({
  draft,
  showErrors,
  onChange,
}: {
  draft: FinderDraft;
  showErrors: boolean;
  onChange: (draft: FinderDraft) => void;
}) {
  const [toAdd, setToAdd] = useState<FinderParameterId | null>(null);
  const [lastAdded, setLastAdded] = useState<FinderParameterId | null>(null);
  const parameterSelect = useRef<SelectProps.Ref>(null);
  const { cpuManufacturer, parameters } = draft;
  const manufacturers = [NO_PREFERENCE, ...CPU_MANUFACTURERS];
  const open = FINDER_PARAMETERS.filter(({ id }) => !parameters.some((added) => added.id === id));

  return (
    <SpaceBetween size="m">
      <Box fontWeight="bold">
        Tell us about your instance type requirements and we&apos;ll list the instance types that
        meet them.
      </Box>
      <FormField label="CPU manufacturer" controlId="finder-cpu-manufacturer">
        <Select
          controlId="finder-cpu-manufacturer"
          options={manufacturers}
          selectedOption={
            manufacturers.find((option) => option.value === cpuManufacturer) ?? NO_PREFERENCE
          }
          onChange={({ detail }) =>
            onChange({ ...draft, cpuManufacturer: detail.selectedOption.value || null })
          }
        />
      </FormField>
      <ExpandableSection headerText="Advanced parameters" defaultExpanded>
        <SpaceBetween size="m">
          {parameters.map((parameter) => (
            <ParameterField
              key={parameter.id}
              parameter={parameter}
              isNew={parameter.id === lastAdded}
              showErrors={showErrors}
              onChange={(changed) =>
                onChange({
                  ...draft,
                  parameters: parameters.map((entry) =>
                    entry.id === changed.id ? changed : entry,
                  ),
                })
              }
              onRemove={() => {
                onChange({
                  ...draft,
                  parameters: parameters.filter((entry) => entry.id !== parameter.id),
                });
                // Its button is gone with it
                parameterSelect.current?.focus();
              }}
            />
          ))}
          <FormField
            label="Add parameters to narrow down the list of recommended instance types"
            controlId="finder-parameter"
            stretch
          >
            <Grid gridDefinition={ADD_PARAMETER_GRID}>
              <Select
                ref={parameterSelect}
                controlId="finder-parameter"
                placeholder="Select a parameter"
                empty="All parameters are added"
                options={open.map(({ id, label }) => ({ value: id, label }))}
                selectedOption={toAdd && { value: toAdd, label: parameterInfo(toAdd).label }}
                onChange={({ detail }) =>
                  setToAdd(detail.selectedOption.value as FinderParameterId)
                }
              />
              <Button
                disabled={!toAdd}
                onClick={() => {
                  if (!toAdd) return;
                  onChange({
                    ...draft,
                    parameters: [...parameters, { id: toAdd, min: '', max: '' }],
                  });
                  setLastAdded(toAdd);
                  setToAdd(null);
                }}
              >
                Add
              </Button>
            </Grid>
          </FormField>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}

interface InstanceTypeFinderModalProps {
  /** The architecture of the chosen AMI; null finds types of every architecture. */
  architecture: string | null;
  /** What happens with the chosen type, for example "Launch instance". */
  chooseLabel: string;
  onChoose: (instanceType: string) => void;
  onDismiss: () => void;
}

function FinderResults({
  types,
  architecture,
  chooseLabel,
  onChoose,
  onTryAgain,
  onDismiss,
}: InstanceTypeFinderModalProps & {
  types: readonly InstanceTypeSummary[];
  onTryAgain: () => void;
}) {
  const { items, collectionProps, paginationProps } = useCollection(types, {
    pagination: { pageSize: RESULTS_PER_PAGE },
    sorting: { defaultState: { sortingColumn: VCPUS_COLUMN } },
    selection: { trackBy: 'instanceType', keepSelection: true },
  });
  const chosen = collectionProps.selectedItems?.[0];
  const scope = architecture
    ? `Current generation instance types that run your AMI (${architecture}).`
    : 'Current generation instance types.';

  return (
    <Modal
      visible
      size={architecture ? 'large' : 'x-large'}
      header={TITLE}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <Button onClick={onTryAgain}>Try again</Button>
            <Button
              variant="primary"
              disabled={!chosen}
              onClick={() => chosen && onChoose(chosen.instanceType)}
            >
              {chooseLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Table
        {...collectionProps}
        items={items}
        variant="embedded"
        selectionType="single"
        columnDefinitions={
          // The AMI decides the architecture
          architecture ? RESULT_COLUMNS : [...RESULT_COLUMNS, ARCHITECTURE_COLUMN]
        }
        ariaLabels={{
          tableLabel: 'Matching instance types',
          selectionGroupLabel: 'Matching instance types selection',
          itemSelectionLabel: (_selection, type) => `Select ${type.instanceType}`,
        }}
        header={
          <Header variant="h3" counter={`(${types.length})`} description={scope}>
            Matching instance types
          </Header>
        }
        pagination={types.length > RESULTS_PER_PAGE && <Pagination {...paginationProps} />}
        empty={
          <EmptyState
            title="No matching instance types"
            description={
              'Choose "Try again", then set wider limits, remove a parameter or choose another CPU ' +
              `manufacturer.${architecture ? ' Another architecture needs another AMI.' : ''}`
            }
          />
        }
      />
    </Modal>
  );
}

/**
 * "Get advice" next to "Instance type", and "Instance type finder" on the Instance types page. The
 * console describes the workload to a model; here the attributes select the types.
 */
export function InstanceTypeFinderModal(props: InstanceTypeFinderModalProps) {
  const [draft, setDraft] = useState(EMPTY_FINDER_DRAFT);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const find = useFindInstanceTypes();

  if (find.data) return <FinderResults {...props} types={find.data} onTryAgain={find.reset} />;

  function submit(): void {
    setHasSubmitted(true);
    if (draft.parameters.some(parameterError)) return;
    find.mutate(toInstanceTypeSearch(draft, props.architecture));
  }

  return (
    <FormModal
      header={TITLE}
      saveLabel="Get instance type advice"
      saving={find.isPending}
      error={dialogFailure(find.error, 'Failed to find instance types')}
      onSave={submit}
      onDismiss={props.onDismiss}
    >
      <FinderFields draft={draft} showErrors={hasSubmitted} onChange={setDraft} />
    </FormModal>
  );
}
