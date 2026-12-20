import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import {
  MAX_VARIABLES,
  type DashboardVariable,
  type VariableInputType,
} from './dashboard-variables';
import { VariableEditorModal } from './VariableEditorModal';

export type VariableModal =
  { kind: 'create' } | { kind: 'edit'; index: number } | { kind: 'manage' };

const INPUT_TYPE_LABELS: Readonly<Record<VariableInputType, string>> = {
  input: 'Text input',
  select: 'Select menu',
  radio: 'Radio button',
};

function valuesSource(variable: DashboardVariable): string {
  if (variable.inputType === 'input') return '-';
  return variable.values.length === 0 && variable.search !== null
    ? 'Metric search'
    : 'Custom values';
}

interface ManageVariablesModalProps {
  variables: readonly DashboardVariable[];
  onEdit: (index: number) => void;
  onCreate: () => void;
  onDelete: (index: number) => void;
  onDismiss: () => void;
}

/** Manage variables (built without a capture): the variables with Edit, Delete and Create. */
function ManageVariablesModal({
  variables,
  onEdit,
  onCreate,
  onDelete,
  onDismiss,
}: ManageVariablesModalProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  // Read the selection from the current list, so a deleted variable is never acted on
  const selected = variables.find((variable) => variable.index === selectedIndex) ?? null;

  return (
    <Modal
      visible
      size="large"
      header="Manage variables"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <Table
        variant="embedded"
        items={[...variables]}
        trackBy={(variable) => String(variable.index)}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedIndex(detail.selectedItems[0]?.index ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Select variable',
          itemSelectionLabel: (_selection, variable) => variable.id,
        }}
        header={
          <Header
            counter={`(${variables.length})`}
            description="Changes apply to the dashboard when you close this dialog, and are kept when you save it."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => {
                    if (!selected) return;
                    onDelete(selected.index);
                    setSelectedIndex(null);
                  }}
                >
                  Delete
                </Button>
                <Button disabled={!selected} onClick={() => selected && onEdit(selected.index)}>
                  Edit
                </Button>
                <Button disabled={variables.length >= MAX_VARIABLES} onClick={onCreate}>
                  Create a variable
                </Button>
              </SpaceBetween>
            }
          >
            Variables
          </Header>
        }
        columnDefinitions={[
          { id: 'id', header: 'Name', cell: (variable) => variable.id },
          { id: 'label', header: 'Label', cell: (variable) => variable.label || '-' },
          {
            id: 'type',
            header: 'Type',
            cell: (variable) => (variable.type === 'property' ? 'Property' : 'Pattern'),
          },
          {
            id: 'changes',
            header: 'Changes',
            cell: (variable) =>
              (variable.type === 'property' ? variable.property : variable.pattern) || '-',
          },
          {
            id: 'input',
            header: 'Input type',
            cell: (variable) => INPUT_TYPE_LABELS[variable.inputType],
          },
          { id: 'values', header: 'Values from', cell: valuesSource },
          {
            id: 'visible',
            header: 'Visible',
            cell: (variable) => (variable.visible ? 'Yes' : 'No'),
          },
        ]}
        empty={
          <Box textAlign="center" color="inherit">
            <b>No variables</b>
            <Box variant="p" color="inherit">
              This dashboard has no variables.
            </Box>
          </Box>
        }
      />
    </Modal>
  );
}

interface VariableModalsProps {
  modal: VariableModal;
  variables: readonly DashboardVariable[];
  rawVariables: readonly unknown[];
  rawWidgets: readonly unknown[];
  onModalChange: (modal: VariableModal | null) => void;
  onApply: (rawVariables: unknown[]) => void;
}

/** The open variables dialog: Manage variables, or the editor to create or edit one. */
export function VariableModals({
  modal,
  variables,
  rawVariables,
  rawWidgets,
  onModalChange,
  onApply,
}: VariableModalsProps) {
  const close = () => onModalChange(null);
  if (modal.kind === 'manage') {
    return (
      <ManageVariablesModal
        variables={variables}
        onCreate={() => onModalChange({ kind: 'create' })}
        onEdit={(index) => onModalChange({ kind: 'edit', index })}
        onDelete={(index) =>
          onApply(rawVariables.filter((_variable, position) => position !== index))
        }
        onDismiss={close}
      />
    );
  }
  const variable =
    modal.kind === 'edit' ? (variables.find((item) => item.index === modal.index) ?? null) : null;
  if (modal.kind === 'edit' && !variable) return null;
  const otherIds = variables.filter((item) => item !== variable).map((item) => item.id);
  return (
    <VariableEditorModal
      variable={variable}
      rawVariables={rawVariables}
      otherIds={otherIds}
      rawWidgets={rawWidgets}
      onDismiss={close}
      onSubmit={(next) => {
        onApply(next);
        close();
      }}
    />
  );
}
