import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { rdsPaths } from '../../rds-paths';
import { DeleteGroupsModal } from '../components/DeleteGroupsModal';
import { GroupTabs } from '../components/GroupTabs';
import { formatCounter } from '../components/table-parts';
import { DEFAULT_OPTION_GROUP_NOTICE, formatValue, formatYesNo } from '../groups-format';
import { useDeleteOptionGroup, useOptionGroup } from '../groups-queries';
import type { OptionGroup, OptionGroupOption } from '../groups-types';
import { CopyOptionGroupModal } from './CopyOptionGroupModal';
import { DeleteOptionModal } from './DeleteOptionModal';
import { OptionGroupNotFound } from './OptionGroupNotFound';

type OpenModal = 'copy' | 'delete' | 'delete-option' | null;

const OPTION_COLUMNS: TableProps.ColumnDefinition<OptionGroupOption>[] = [
  { id: 'name', header: 'Option name', cell: (option) => option.name, isRowHeader: true },
  { id: 'description', header: 'Description', cell: (option) => formatValue(option.description) },
  {
    id: 'settings',
    header: 'Settings',
    cell: (option) =>
      option.settings.length === 0 ? (
        EMPTY_VALUE
      ) : (
        <SpaceBetween size="xxxs">
          {option.settings.map((setting) => (
            <Box key={setting.name} variant="span">
              {setting.name}: {formatValue(setting.value)}
            </Box>
          ))}
        </SpaceBetween>
      ),
  },
  { id: 'port', header: 'Port', cell: (option) => option.port ?? EMPTY_VALUE },
  {
    id: 'securityGroups',
    header: 'Security groups',
    cell: (option) => formatValue(option.securityGroupIds.join(', ')),
  },
  { id: 'persistent', header: 'Persistent', cell: (option) => formatYesNo(option.persistent) },
  { id: 'permanent', header: 'Permanent', cell: (option) => formatYesNo(option.permanent) },
];

interface OptionsTableProps {
  group: OptionGroup;
  onDeleteOptions: (optionNames: string[]) => void;
}

function OptionsTable({ group, onDeleteOptions }: OptionsTableProps) {
  const { items, collectionProps } = useCollection(group.options, {
    selection: { trackBy: 'name' },
  });
  const navigate = useNavigate();
  const selected = collectionProps.selectedItems ?? [];
  const [single] = selected.length === 1 ? selected : [];

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={OPTION_COLUMNS}
      variant="container"
      wrapLines
      selectionType="multi"
      trackBy="name"
      ariaLabels={{
        selectionGroupLabel: 'Option selection',
        allItemsSelectionLabel: () => 'Select all options',
        itemSelectionLabel: (_selection, option) => `Select ${option.name}`,
        tableLabel: 'Options',
      }}
      header={
        <Header
          counter={formatCounter(group.options.length, selected.length)}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={group.isDefault}
                disabledReason={group.isDefault ? DEFAULT_OPTION_GROUP_NOTICE : undefined}
                onClick={() => navigate(rdsPaths.addOption(group.name))}
              >
                Add option
              </Button>
              <Button
                disabled={!single}
                onClick={() => single && navigate(rdsPaths.modifyOption(group.name, single.name))}
              >
                Modify option
              </Button>
              <Button
                disabled={selected.length === 0}
                onClick={() => onDeleteOptions(selected.map((option) => option.name))}
              >
                Delete option
              </Button>
            </SpaceBetween>
          }
        >
          Options
        </Header>
      }
      empty={<EmptyState title="No options" description="This option group has no options." />}
    />
  );
}

/** Built without a capture, from console conventions. */
export function OptionGroupDetailsPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const group = useOptionGroup(name);
  const deleteOptionGroup = useDeleteOptionGroup();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [optionNames, setOptionNames] = useState<string[]>([]);

  if (group.isPending) return <LoadingState text="Loading option group" />;
  if (isNotFound(group.error)) return <OptionGroupNotFound name={name} />;
  if (group.error) {
    return (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="option group"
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
            <Button onClick={() => setOpenModal('copy')}>Copy</Button>
          </SpaceBetween>
        }
      >
        {details.name}
      </Header>
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: details.name },
            { label: 'Description', value: formatValue(details.description) },
            { label: 'Engine', value: formatValue(details.engine) },
            { label: 'Engine version', value: formatValue(details.majorEngineVersion) },
            {
              label: 'ARN',
              value: details.arn ? <CopyableValue label="ARN" value={details.arn} /> : EMPTY_VALUE,
            },
            ...(details.copiedFrom
              ? [
                  { label: 'Copied from', value: details.copiedFrom },
                  { label: 'Copy time', value: formatDateTime(details.copyTime) },
                ]
              : []),
          ]}
        />
      </Container>
      <GroupTabs
        group={details}
        isDefault={details.isDefault}
        contentLabel="Options"
        content={
          <OptionsTable
            group={details}
            onDeleteOptions={(names) => {
              setOptionNames(names);
              setOpenModal('delete-option');
            }}
          />
        }
        noTagsText="This option group has no tags."
      />
      {openModal === 'copy' && (
        <CopyOptionGroupModal sourceName={details.name} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete-option' && (
        <DeleteOptionModal
          group={details}
          initialOptionNames={optionNames}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteGroupsModal
          resourceLabel="option group"
          groups={[details]}
          nameOf={(optionGroup) => optionGroup.name}
          deleteGroup={(optionGroup) => deleteOptionGroup.mutateAsync(optionGroup.name)}
          onDismiss={() => setOpenModal(null)}
          onDeleted={(deleted) => {
            if (deleted.length > 0) navigate(rdsPaths.optionGroups);
          }}
        />
      )}
    </SpaceBetween>
  );
}
