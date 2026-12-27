import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { type ParameterGroupKind, rdsPaths } from '../../rds-paths';
import { DeleteGroupsModal } from '../components/DeleteGroupsModal';
import { GroupTabs } from '../components/GroupTabs';
import {
  formatCounter,
  matchesCountText,
  NoMatch,
  PAGINATION_LABELS,
} from '../components/table-parts';
import { DEFAULT_GROUP_NOTICE, formatValue, PARAMETER_GROUP_TYPE_LABELS } from '../groups-format';
import { useDeleteParameterGroup, useParameterGroup, useParameters } from '../groups-queries';
import type { ParameterGroup } from '../groups-types';
import { CopyParameterGroupModal } from './CopyParameterGroupModal';
import { matchesParameter, parameterColumns } from './parameter-columns';
import { ParameterGroupNotFound } from './ParameterGroupNotFound';
import { ResetParametersModal } from './ResetParametersModal';

type OpenModal = 'copy' | 'delete' | 'reset' | null;

interface ParametersTableProps {
  group: ParameterGroup;
  onReset: (parameterNames: string[]) => void;
}

function ParametersTable({ group, onReset }: ParametersTableProps) {
  const parameters = useParameters(group.kind, group.name);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(false);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(parameters.data ?? [], {
      filtering: {
        filteringFunction: matchesParameter,
        empty: 'No parameters',
        noMatch: <NoMatch resourceLabel="parameters" onClear={() => actions.setFiltering('')} />,
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name', keepSelection: true },
    });
  const selected = collectionProps.selectedItems ?? [];

  return (
    <SpaceBetween size="m">
      {parameters.error && (
        <ResourceErrorAlert
          error={parameters.error}
          resourceLabel="parameters"
          onRetry={() => void parameters.refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={parameterColumns()}
        variant="container"
        resizableColumns
        wrapLines={wrapLines}
        selectionType={group.isDefault ? undefined : 'multi'}
        trackBy="name"
        loading={parameters.isPending}
        loadingText="Loading parameters"
        ariaLabels={{
          selectionGroupLabel: 'Parameter selection',
          allItemsSelectionLabel: () => 'Select all parameters',
          itemSelectionLabel: (_selection, parameter) => `Select ${parameter.name}`,
          tableLabel: 'Parameters',
        }}
        header={
          <Header
            counter={formatCounter(parameters.data?.length ?? 0, selected.length)}
            actions={
              group.isDefault ? undefined : (
                <Button
                  disabled={selected.length === 0}
                  onClick={() => {
                    onReset(selected.map((parameter) => parameter.name));
                    actions.setSelectedItems([]);
                  }}
                >
                  Reset
                </Button>
              )
            }
          >
            Parameters
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter parameters"
            filteringAriaLabel="Filter parameters"
            countText={matchesCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="parameters"
            onPageSizeChange={setPageSize}
            wrapLines={{ value: wrapLines, onChange: setWrapLines }}
          />
        }
      />
    </SpaceBetween>
  );
}

/** Built without a capture, from console conventions. */
function ParameterGroupDetailsPage({ kind }: { kind: ParameterGroupKind }) {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const group = useParameterGroup(kind, name);
  const deleteParameterGroup = useDeleteParameterGroup();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [resetNames, setResetNames] = useState<string[]>([]);

  if (group.isPending) return <LoadingState text="Loading parameter group" />;
  if (isNotFound(group.error)) return <ParameterGroupNotFound name={name} />;
  if (group.error) {
    return (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="parameter group"
        onRetry={() => void group.refetch()}
      />
    );
  }
  const details = group.data;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={details.isDefault} onClick={() => setOpenModal('delete')}>
              Delete
            </Button>
            <Button disabled={details.isDefault} onClick={() => setOpenModal('copy')}>
              Copy
            </Button>
            <Button
              variant="primary"
              disabled={details.isDefault}
              onClick={() => navigate(rdsPaths.editParameterGroup(kind, details.name))}
            >
              Edit
            </Button>
          </SpaceBetween>
        }
      >
        {details.name}
      </Header>
      {details.isDefault && <Alert type="info">{DEFAULT_GROUP_NOTICE}</Alert>}
      <Container header={<Header variant="h2">Parameter group details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Parameter group name', value: details.name },
            { label: 'Description', value: formatValue(details.description) },
            { label: 'Family', value: formatValue(details.family) },
            { label: 'Type', value: PARAMETER_GROUP_TYPE_LABELS[details.kind] },
            {
              label: 'ARN',
              value: details.arn ? <CopyableValue label="ARN" value={details.arn} /> : EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <GroupTabs
        group={details}
        isDefault={details.isDefault}
        contentLabel="Parameters"
        content={
          <ParametersTable
            group={details}
            onReset={(parameterNames) => {
              setResetNames(parameterNames);
              setOpenModal('reset');
            }}
          />
        }
        noTagsText="This parameter group has no tags."
      />
      {openModal === 'copy' && (
        <CopyParameterGroupModal
          kind={kind}
          sourceName={details.name}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'reset' && (
        <ResetParametersModal
          kind={kind}
          groupName={details.name}
          parameterNames={resetNames}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteGroupsModal
          resourceLabel="parameter group"
          groups={[details]}
          nameOf={(parameterGroup) => parameterGroup.name}
          deleteGroup={(parameterGroup) =>
            deleteParameterGroup.mutateAsync({ kind, name: parameterGroup.name })
          }
          onDismiss={() => setOpenModal(null)}
          onDeleted={(deleted) => {
            if (deleted.length > 0) navigate(rdsPaths.parameterGroups);
          }}
        />
      )}
    </SpaceBetween>
  );
}

export function InstanceParameterGroupDetailsPage() {
  return <ParameterGroupDetailsPage kind="instance" />;
}

export function ClusterParameterGroupDetailsPage() {
  return <ParameterGroupDetailsPage kind="cluster" />;
}
