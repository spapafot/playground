import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import { JsonEditor } from '../../../../components/JsonEditor';
import type { ToolConfiguration } from '../../catalog/catalog-types';
import {
  hasToolsDraftErrors,
  MISSING_TOOL,
  toToolConfiguration,
  toToolsDraft,
  validateToolsDraft,
  withNewTool,
  withoutTool,
  type ToolDraft,
  type ToolDraftErrors,
  type ToolsDraft,
} from '../prompt-tools';

const SCHEMA_EDITOR_HEIGHT_PX = 160;

interface ToolFieldsProps {
  tool: ToolDraft;
  /** Counted from 1. */
  position: number;
  errors: ToolDraftErrors | undefined;
  onChange: (changes: Partial<ToolDraft>) => void;
  onRemove: () => void;
}

function ToolFields({ tool, position, errors, onChange, onRemove }: ToolFieldsProps) {
  return (
    <div role="group" aria-label={`Tool ${position}`}>
      <Container
        header={
          <Header
            variant="h3"
            actions={
              <Button formAction="none" ariaLabel={`Remove tool ${position}`} onClick={onRemove}>
                Remove
              </Button>
            }
          >
            Tool {position}
          </Header>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Name" errorText={errors?.name}>
            <Input
              value={tool.name}
              placeholder="Enter a name, such as get_weather"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            stretch
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            description="Tells the model what the tool does and when to use it."
          >
            <Input
              value={tool.description}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          <FormField
            stretch
            label="Input schema"
            description="A JSON schema of the values that the model gives to the tool."
          >
            <JsonEditor
              value={tool.inputSchema}
              height={SCHEMA_EDITOR_HEIGHT_PX}
              ariaLabel={`Input schema of tool ${position}`}
              errorText={errors?.inputSchema}
              onChange={(inputSchema) => onChange({ inputSchema })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </div>
  );
}

interface ToolChoiceFieldProps {
  draft: ToolsDraft;
  errorText?: string;
  onChange: (choice: string) => void;
}

function ToolChoiceField({ draft, errorText, onChange }: ToolChoiceFieldProps) {
  const { tools, choice, missingToolName } = draft;
  const options = [
    { value: 'auto', label: 'Auto', description: 'The model decides whether it uses a tool.' },
    { value: 'any', label: 'Any', description: 'The model has to use one of the tools.' },
    ...tools
      .filter((tool) => tool.name !== '')
      .map(({ id, name }) => ({
        value: id,
        label: name,
        description: 'The model has to use this tool.',
      })),
    ...(missingToolName === null
      ? []
      : [
          {
            value: MISSING_TOOL,
            label: missingToolName,
            description: 'The prompt has no tool with this name.',
          },
        ]),
  ];
  return (
    <FormField label="Tool choice" errorText={errorText}>
      <Select
        options={options}
        selectedOption={options.find((option) => option.value === choice) ?? null}
        placeholder="Choose an option"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

interface ConfigureToolsModalProps {
  toolConfiguration: ToolConfiguration;
  onApply: (toolConfiguration: ToolConfiguration) => void;
  onDismiss: () => void;
}

/** The tools of a prompt, built without a capture. "Save draft" of the builder stores them. */
export function ConfigureToolsModal({
  toolConfiguration,
  onApply,
  onDismiss,
}: ConfigureToolsModalProps) {
  const [draft, setDraft] = useState(() => toToolsDraft(toolConfiguration));
  // Errors stay hidden until the first "Apply", then follow every edit
  const [isChecked, setIsChecked] = useState(false);
  const errors = validateToolsDraft(draft);
  const shownErrors = isChecked ? errors : null;

  function changeTool(id: string, changes: Partial<ToolDraft>): void {
    setDraft((current) => ({
      ...current,
      tools: current.tools.map((tool) => (tool.id === id ? { ...tool, ...changes } : tool)),
    }));
  }

  function apply(): void {
    setIsChecked(true);
    if (!hasToolsDraftErrors(errors)) onApply(toToolConfiguration(draft));
  }

  return (
    <FormModal
      header="Configure tools"
      size="large"
      saveLabel="Apply"
      saving={false}
      onSave={apply}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box color="text-body-secondary">
          The model does not run a tool. It answers with the name of the tool and the input for it,
          and your application runs it.
        </Box>
        {draft.tools.map((tool, index) => (
          <ToolFields
            key={tool.id}
            tool={tool}
            position={index + 1}
            errors={shownErrors?.tools[index]}
            onChange={(changes) => changeTool(tool.id, changes)}
            onRemove={() => setDraft((current) => withoutTool(current, tool.id))}
          />
        ))}
        {draft.tools.length === 0 && <Box color="text-status-inactive">No tools</Box>}
        <Button iconName="add-plus" formAction="none" onClick={() => setDraft(withNewTool)}>
          Add tool
        </Button>
        {draft.tools.length > 0 && (
          <ToolChoiceField
            draft={draft}
            errorText={shownErrors?.choice}
            onChange={(choice) => setDraft((current) => ({ ...current, choice }))}
          />
        )}
      </SpaceBetween>
    </FormModal>
  );
}
