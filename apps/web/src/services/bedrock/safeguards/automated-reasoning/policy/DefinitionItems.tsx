import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ActionLink } from '../../../../../components/ActionLink';
import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { type ResourceQuery, ResourceTable } from '../../../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../../../config';
import { useUpdatePolicyDefinition } from '../../safeguards-queries';
import type { PolicyDefinition, QualityReport } from '../../safeguards-types';
import { annotationCount } from '../annotations/annotation-format';
import type { PolicyAnnotation } from '../annotations/annotations-api';
import { definitionInput } from '../policy-form';
import {
  type DefinitionItemKind,
  type DefinitionRule,
  type DefinitionType,
  type DefinitionVariable,
  deletionBlockedReason,
  itemIssues,
  ruleText,
  variableTypeLabel,
  withoutItem,
} from './definition-items';
import { RuleModal } from './RuleModal';
import { TypeModal } from './TypeModal';
import { VariableModal } from './VariableModal';

const KIND_LABELS: Record<DefinitionItemKind, string> = {
  rule: 'rule',
  variable: 'variable',
  type: 'custom variable type',
};

/** All columns fit in a window of 1440 pixels. */
const COLUMN_WIDTHS = { name: 200, issues: 145, annotations: 135, actions: 105 } as const;

/** No item adds a new one. */
type OpenDialog =
  | { kind: 'rule'; item?: DefinitionRule }
  | { kind: 'variable'; item?: DefinitionVariable }
  | { kind: 'type'; item?: DefinitionType };

interface DeletedItem {
  kind: DefinitionItemKind;
  name: string;
}

interface DefinitionItemsProps {
  policyId: string;
  /** The working draft. */
  definition: PolicyDefinition;
  /** The findings of the latest build. */
  qualityReport: QualityReport | null | undefined;
  /** The annotations of the latest build. */
  annotations: readonly PolicyAnnotation[];
}

/** What the console says about an issue; the others have no text there that is known. */
const ISSUE_EXPLANATIONS: Record<string, string> = {
  'Unused variable': 'This variable is not referenced by any of the policy rules.',
};

function Issues({ issues }: { issues: readonly string[] }) {
  if (issues.length === 0) return EMPTY_VALUE;
  return issues.map((issue) => {
    const status = <StatusIndicator type="warning">{issue}</StatusIndicator>;
    const explanation = ISSUE_EXPLANATIONS[issue];
    if (!explanation) return <div key={issue}>{status}</div>;
    return (
      <Popover key={issue} dismissButton={false} size="small" content={explanation}>
        {status}
      </Popover>
    );
  });
}

// The table knows its sorting column by the function, so it has to be the same on every render
function compareRules(first: DefinitionRule, second: DefinitionRule): number {
  return ruleText(first).localeCompare(ruleText(second));
}

function compareVariableTypes(first: DefinitionVariable, second: DefinitionVariable): number {
  return variableTypeLabel(first.type, []).localeCompare(variableTypeLabel(second.type, []));
}

/** The definition is read already, so a table has nothing to load. */
function readQuery<Item>(data: Item[]): ResourceQuery<Item> {
  return {
    data,
    error: null,
    isPending: false,
    isFetching: false,
    refetch: () => Promise.resolve(),
  };
}

/** "Definitions" of a policy: its rules, variables and custom types, each to add, edit and delete. */
export function DefinitionItems({
  policyId,
  definition,
  qualityReport,
  annotations,
}: DefinitionItemsProps) {
  const deletion = useUpdatePolicyDefinition(policyId);
  const [dialog, setDialog] = useState<OpenDialog>();
  const [deletedItem, setDeletedItem] = useState<DeletedItem>();
  const { rules, variables, types } = definition;
  const closeDialog = () => setDialog(undefined);
  const modalProps = { policyId, definition, onDismiss: closeDialog };

  /** The columns that all three tables end with. */
  function lastColumns<Item>(
    kind: DefinitionItemKind,
    nameOf: (item: Item) => string,
    onEdit: (item: Item) => void,
  ): TableProps.ColumnDefinition<Item>[] {
    return [
      {
        id: 'issues',
        header: 'Issues',
        cell: (item) => <Issues issues={itemIssues(qualityReport, kind, nameOf(item))} />,
        width: COLUMN_WIDTHS.issues,
      },
      {
        id: 'annotations',
        header: 'Annotations',
        cell: (item) => annotationCount(annotations, kind, nameOf(item)) || EMPTY_VALUE,
        width: COLUMN_WIDTHS.annotations,
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (item) => {
          const name = nameOf(item);
          const blockedReason = deletionBlockedReason(definition, kind, name);
          return (
            <ButtonDropdown
              variant="inline-icon"
              expandToViewport
              ariaLabel={`Actions for ${name}`}
              items={[
                { id: 'edit', text: 'Update' },
                {
                  id: 'delete',
                  text: 'Delete',
                  disabled: blockedReason !== undefined,
                  disabledReason: blockedReason,
                },
              ]}
              onItemClick={({ detail }) => {
                if (detail.id === 'edit') onEdit(item);
                else setDeletedItem({ kind, name });
              }}
            />
          );
        },
        width: COLUMN_WIDTHS.actions,
      },
    ];
  }

  const editRule = (item: DefinitionRule) => setDialog({ kind: 'rule', item });
  const editVariable = (item: DefinitionVariable) => setDialog({ kind: 'variable', item });
  const typeLabel = ({ type }: DefinitionVariable) => variableTypeLabel(type, types);
  const valuesText = ({ values }: DefinitionType) => values.map(({ value }) => value).join(', ');

  const ruleColumns: TableProps.ColumnDefinition<DefinitionRule>[] = [
    {
      id: 'id',
      header: 'ID',
      cell: (rule) => <ActionLink onClick={() => editRule(rule)}>{rule.id}</ActionLink>,
      sortingField: 'id',
      isRowHeader: true,
      width: 150,
    },
    {
      id: 'rule',
      header: 'Rule',
      cell: (rule) => <Box variant="code">{ruleText(rule)}</Box>,
      sortingComparator: compareRules,
      width: 540,
    },
    ...lastColumns<DefinitionRule>('rule', ({ id }) => id, editRule),
  ];

  const variableColumns: TableProps.ColumnDefinition<DefinitionVariable>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (variable) => (
        <ActionLink onClick={() => editVariable(variable)}>{variable.name}</ActionLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
      width: COLUMN_WIDTHS.name,
    },
    {
      id: 'type',
      header: 'Type',
      cell: typeLabel,
      sortingComparator: compareVariableTypes,
      width: 140,
    },
    {
      id: 'description',
      header: 'Description',
      cell: ({ description }) => description || EMPTY_VALUE,
      width: 350,
    },
    ...lastColumns<DefinitionVariable>('variable', ({ name }) => name, editVariable),
  ];

  const typeColumns: TableProps.ColumnDefinition<DefinitionType>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: ({ name }) => name,
      sortingField: 'name',
      isRowHeader: true,
      width: COLUMN_WIDTHS.name,
    },
    {
      id: 'description',
      header: 'Description',
      cell: ({ description }) => description || EMPTY_VALUE,
      width: 240,
    },
    {
      id: 'values',
      header: 'Values',
      cell: (type) => <Box variant="code">{valuesText(type)}</Box>,
      width: 240,
    },
    ...lastColumns<DefinitionType>(
      'type',
      ({ name }) => name,
      (item) => setDialog({ kind: 'type', item }),
    ),
  ];

  return (
    <SpaceBetween size="l">
      <ResourceTable
        title="Rules"
        variant="container"
        hidesRefresh
        query={readQuery(rules)}
        columnDefinitions={ruleColumns}
        defaultSorting={{ columnId: 'rule', isDescending: false }}
        getKey={({ id }) => id}
        getName={({ id }) => id}
        getSearchTexts={(rule) => [rule.id, ruleText(rule), rule.expression]}
        emptyTitle="No rules"
        emptyDescription="Add a rule that says what must be true."
        renderActions={() => (
          <Button
            iconName="add-plus"
            ariaLabel="Add rule"
            onClick={() => setDialog({ kind: 'rule' })}
          />
        )}
      />
      <ResourceTable
        title="Variables"
        variant="container"
        hidesRefresh
        query={readQuery(variables)}
        columnDefinitions={variableColumns}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={(variable) => [
          variable.name,
          typeLabel(variable),
          variable.description ?? '',
        ]}
        emptyTitle="No variables"
        emptyDescription="Add the values that the rules compare."
        renderActions={() => (
          <Button
            iconName="add-plus"
            ariaLabel="Add variable"
            onClick={() => setDialog({ kind: 'variable' })}
          />
        )}
      />
      <ResourceTable
        title="Custom variable types"
        variant="container"
        hidesRefresh
        query={readQuery(types)}
        columnDefinitions={typeColumns}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={(type) => [type.name, type.description ?? '', valuesText(type)]}
        emptyTitle="No custom variable types"
        emptyDescription="Add a type for a variable that can have only certain values."
        renderActions={() => (
          <Button
            iconName="add-plus"
            ariaLabel="Add custom variable type"
            onClick={() => setDialog({ kind: 'type' })}
          />
        )}
      />
      {dialog?.kind === 'rule' && <RuleModal {...modalProps} item={dialog.item} />}
      {dialog?.kind === 'variable' && <VariableModal {...modalProps} item={dialog.item} />}
      {dialog?.kind === 'type' && <TypeModal {...modalProps} item={dialog.item} />}
      {deletedItem && (
        <DeleteResourceModal
          resourceType={KIND_LABELS[deletedItem.kind]}
          name={deletedItem.name}
          deletion={deletion}
          variables={{
            definition: definitionInput(
              withoutItem(definition, deletedItem.kind, deletedItem.name),
            ),
            loaded: definition,
          }}
          onDismiss={() => setDeletedItem(undefined)}
        />
      )}
    </SpaceBetween>
  );
}
