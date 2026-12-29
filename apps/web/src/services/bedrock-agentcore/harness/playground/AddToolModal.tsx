import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import type { ToolGroup, ToolOption } from '../tool-options';
import { TOOL_TEXTS } from '../tool-texts';

/** The tools of the harness that the chat can only take back, as a type of their own. */
const OTHER_TOOLS = 'others';

interface AddToolModalProps {
  groups: readonly ToolGroup[];
  others: readonly ToolOption[];
  isLoading: boolean;
  /** The tools that the chat has already. */
  toolKeys: readonly string[];
  onAdd: (toolKey: string) => void;
  onDismiss: () => void;
}

interface ToolType {
  type: string;
  label: string;
  placeholder: string;
  empty: string;
  options: readonly ToolOption[];
}

function toolTypes(groups: readonly ToolGroup[], others: readonly ToolOption[]): ToolType[] {
  const addable = groups.map(({ type, options }) => ({ ...TOOL_TEXTS[type], type, options }));
  if (others.length === 0) return addable;
  return [
    ...addable,
    {
      type: OTHER_TOOLS,
      label: 'Other tools of this harness',
      placeholder: 'Select tool',
      empty: 'No tools',
      options: others,
    },
  ];
}

/** "Add tool". What it asks for after the type is built without a capture. */
export function AddToolModal({
  groups,
  others,
  isLoading,
  toolKeys,
  onAdd,
  onDismiss,
}: AddToolModalProps) {
  const [type, setType] = useState<string | null>(null);
  const [tool, setTool] = useState<ToolOption | null>(null);
  const types = toolTypes(groups, others);
  const selected = types.find((option) => option.type === type);
  return (
    <FormModal
      header="Add tool"
      saveLabel="Add"
      saving={false}
      saveDisabled={!tool}
      onSave={() => tool && onAdd(tool.value)}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Select tool type" stretch>
          <Select
            placeholder="Select tool type"
            selectedOption={selected ? { value: selected.type, label: selected.label } : null}
            options={types.map(({ type: value, label }) => ({ value, label }))}
            onChange={({ detail }) => {
              setType(detail.selectedOption.value ?? null);
              setTool(null);
            }}
          />
        </FormField>
        {selected && (
          <FormField label={selected.label} stretch>
            <Select
              placeholder={selected.placeholder}
              selectedOption={tool}
              options={selected.options.map((option) => ({
                ...option,
                disabled: toolKeys.includes(option.value),
                disabledReason: 'The chat has this tool already.',
              }))}
              filteringType="auto"
              statusType={isLoading ? 'loading' : 'finished'}
              loadingText="Loading tools"
              empty={selected.empty}
              onChange={({ detail: { selectedOption } }) =>
                setTool(
                  selected.options.find(({ value }) => value === selectedOption.value) ?? null,
                )
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
