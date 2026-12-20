import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { MAX_PROCESSORS } from './transformer-form';
import {
  definitionOf,
  emptyEntry,
  emptyProcessorDraft,
  type FieldValues,
  isParser,
  PROCESSOR_TYPES,
  type ProcessorDraft,
  type ProcessorField,
  type ProcessorType,
} from './transformer-processors';

const TYPE_OPTIONS = PROCESSOR_TYPES.map((type) => ({
  value: type,
  label: definitionOf(type).label,
  description: isParser(type) ? `${type} (parser)` : type,
}));

interface FieldControlProps {
  field: ProcessorField;
  value: string | boolean | undefined;
  ariaLabel: string;
  onChange: (value: string | boolean) => void;
  /** In a row of entries the column header names the control, so a checkbox shows no text. */
  isInEntryRow?: boolean;
}

function FieldControl({ field, value, ariaLabel, onChange, isInEntryRow }: FieldControlProps) {
  if (field.kind === 'boolean') {
    return (
      <Checkbox checked={value === true} onChange={({ detail }) => onChange(detail.checked)}>
        {isInEntryRow === true ? undefined : field.label}
      </Checkbox>
    );
  }
  return (
    <Input
      value={String(value ?? '')}
      ariaLabel={ariaLabel}
      placeholder={field.placeholder}
      onChange={({ detail }) => onChange(detail.value)}
    />
  );
}

interface ProcessorPanelProps {
  draft: ProcessorDraft;
  position: number;
  count: number;
  errorText?: string;
  onChange: (draft: ProcessorDraft) => void;
  onMove: (offset: number) => void;
  onRemove: () => void;
}

function ProcessorPanel({
  draft,
  position,
  count,
  errorText,
  onChange,
  onMove,
  onRemove,
}: ProcessorPanelProps) {
  const definition = definitionOf(draft.type);
  const number = position + 1;
  const selected = TYPE_OPTIONS.find((option) => option.value === draft.type) ?? null;

  function changeEntry(index: number, name: string, value: string | boolean): void {
    const entries = draft.entries.map((entry, entryIndex) =>
      entryIndex === index ? { ...entry, [name]: value } : entry,
    );
    onChange({ ...draft, entries });
  }

  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="arrow-up"
                ariaLabel={`Move processor ${number} up`}
                disabled={position === 0}
                onClick={() => onMove(-1)}
              />
              <Button
                iconName="arrow-down"
                ariaLabel={`Move processor ${number} down`}
                disabled={position === count - 1}
                onClick={() => onMove(1)}
              />
              <Button onClick={onRemove} ariaLabel={`Remove processor ${number}`}>
                Remove
              </Button>
            </SpaceBetween>
          }
        >
          {`Processor ${number}`}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField label={`Processor ${number} type`} errorText={errorText}>
          <Select
            selectedOption={selected}
            options={TYPE_OPTIONS}
            filteringType="auto"
            onChange={({ detail }) =>
              onChange(emptyProcessorDraft(detail.selectedOption.value as ProcessorType))
            }
          />
        </FormField>
        {definition.fields.map((field) =>
          field.kind === 'boolean' ? (
            <FieldControl
              key={field.name}
              field={field}
              value={draft.values[field.name]}
              ariaLabel={`${field.label} ${number}`}
              onChange={(value) =>
                onChange({ ...draft, values: { ...draft.values, [field.name]: value } })
              }
            />
          ) : (
            <FormField
              key={field.name}
              label={field.label}
              constraintText={field.kind === 'list' ? 'Separate values with commas.' : undefined}
            >
              <FieldControl
                field={field}
                value={draft.values[field.name]}
                ariaLabel={`${field.label} of processor ${number}`}
                onChange={(value) =>
                  onChange({ ...draft, values: { ...draft.values, [field.name]: value } })
                }
              />
            </FormField>
          ),
        )}
        {definition.entries !== undefined && (
          <AttributeEditor<FieldValues>
            items={draft.entries}
            addButtonText="Add entry"
            removeButtonText="Remove"
            empty="No entries"
            onAddButtonClick={() =>
              onChange({ ...draft, entries: [...draft.entries, emptyEntry(draft.type)] })
            }
            onRemoveButtonClick={({ detail }) =>
              onChange({
                ...draft,
                entries: draft.entries.filter((_entry, index) => index !== detail.itemIndex),
              })
            }
            definition={definition.entries.map((field) => ({
              // Cloudscape needs a label per column: it names the column's controls
              label: field.label,
              control: (entry: FieldValues, index: number) => (
                <FieldControl
                  field={field}
                  value={entry[field.name]}
                  ariaLabel={`${field.label} ${index + 1} of processor ${number}`}
                  onChange={(value) => changeEntry(index, field.name, value)}
                  isInEntryRow
                />
              ),
            }))}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

interface ProcessorFormEditorProps {
  drafts: ProcessorDraft[];
  errors: Record<number, string>;
  onChange: (drafts: ProcessorDraft[]) => void;
}

/** Built without a capture: a panel per processor, in the order they run. */
export function ProcessorFormEditor({ drafts, errors, onChange }: ProcessorFormEditorProps) {
  function replace(index: number, draft: ProcessorDraft): void {
    onChange(drafts.map((current, position) => (position === index ? draft : current)));
  }

  function move(index: number, offset: number): void {
    const next = [...drafts];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + offset, 0, moved);
    onChange(next);
  }

  return (
    <SpaceBetween size="m">
      {drafts.map((draft, index) => (
        <ProcessorPanel
          // Panels have no identity of their own; the position is what the user edits
          key={index}
          draft={draft}
          position={index}
          count={drafts.length}
          errorText={errors[index]}
          onChange={(next) => replace(index, next)}
          onMove={(offset) => move(index, offset)}
          onRemove={() => onChange(drafts.filter((_draft, position) => position !== index))}
        />
      ))}
      <Button
        iconName="add-plus"
        disabled={drafts.length >= MAX_PROCESSORS}
        onClick={() =>
          onChange([...drafts, emptyProcessorDraft(drafts.length === 0 ? 'parseJSON' : 'addKeys')])
        }
      >
        Add processor
      </Button>
    </SpaceBetween>
  );
}
