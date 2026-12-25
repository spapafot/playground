import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import type {
  ChoiceField,
  ColorField,
  NumberField,
  StyleField,
  StyleSection,
  SwitchField,
} from './style-fields';
import { hasModes, type StyleMode, toCssColor, toStoredColor } from './style-settings';
import type { StyleDraft } from './use-style-draft';

const FIELD_COLUMNS = 2;
const HEX_COLOR_LENGTH = 7;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const FALLBACK_COLOR = '#000000';

interface FieldProps<Field> {
  field: Field;
  mode: StyleMode;
  draft: StyleDraft;
  errorText?: string;
}

function firstValue({ field, mode, draft }: FieldProps<StyleField>) {
  return draft.valueOf(field.paths[0] ?? '', mode);
}

function ColorInput(props: FieldProps<ColorField>) {
  const { field, mode, draft, errorText } = props;
  const value = String(firstValue(props) ?? '');
  const cssColor = toCssColor(value);
  const opacity = cssColor?.slice(HEX_COLOR_LENGTH) ?? '';

  function setColor(text: string): void {
    draft.setValue(field, mode, toStoredColor(text) ?? text);
  }

  return (
    <FormField label={field.label} errorText={errorText}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="color"
          aria-label={`Pick the ${field.label.toLowerCase()}`}
          value={cssColor?.slice(0, HEX_COLOR_LENGTH) ?? FALLBACK_COLOR}
          onChange={(event) => setColor(`${event.target.value}${opacity}`)}
          style={{ width: 32, height: 32, padding: 2, flex: 'none' }}
        />
        <Input value={cssColor ?? value} onChange={({ detail }) => setColor(detail.value)} />
      </div>
    </FormField>
  );
}

function NumberInput(props: FieldProps<NumberField>) {
  const { field, mode, draft, errorText } = props;

  function setNumber(text: string): void {
    draft.setValue(field, mode, WHOLE_NUMBER_PATTERN.test(text) ? Number(text) : text);
  }

  return (
    <FormField label={field.label} errorText={errorText}>
      <Input
        type="number"
        inputMode="numeric"
        value={String(firstValue(props) ?? '')}
        onChange={({ detail }) => setNumber(detail.value)}
      />
    </FormField>
  );
}

function SwitchInput(props: FieldProps<SwitchField>) {
  const { field, mode, draft } = props;
  return (
    <Toggle
      checked={firstValue(props) === true}
      onChange={({ detail }) => draft.setValue(field, mode, detail.checked)}
    >
      {field.label}
    </Toggle>
  );
}

function ChoiceInput(props: FieldProps<ChoiceField>) {
  const { field, mode, draft } = props;
  const value = firstValue(props);
  const options = field.options.map((option) => ({
    label: option.label,
    value: JSON.stringify(option.value),
  }));
  const selected = options.find((option) => option.value === JSON.stringify(value));
  // A value that the list does not have stays visible, and in the style, until another is chosen
  const storedOnly = value === undefined ? null : { label: String(value), value: String(value) };

  function choose(optionValue: string | undefined): void {
    const chosen = field.options.find((option) => JSON.stringify(option.value) === optionValue);
    if (!chosen) return;
    draft.setValue(
      field,
      mode,
      typeof chosen.value === 'string' ? chosen.value : [...chosen.value],
    );
  }

  return (
    <FormField label={field.label}>
      <Select
        selectedOption={selected ?? storedOnly}
        options={options}
        onChange={({ detail }) => choose(detail.selectedOption.value)}
      />
    </FormField>
  );
}

function StyleFieldInput({ field, ...props }: FieldProps<StyleField>) {
  switch (field.kind) {
    case 'color':
      return <ColorInput {...props} field={field} />;
    case 'number':
      return <NumberInput {...props} field={field} />;
    case 'switch':
      return <SwitchInput {...props} field={field} />;
    case 'choice':
      return <ChoiceInput {...props} field={field} />;
  }
}

/** The fields of some sections. A color stands for the mode that the preview shows. */
export function StyleSections({
  sections,
  mode,
  draft,
  showErrors,
}: {
  sections: readonly StyleSection[];
  mode: StyleMode;
  draft: StyleDraft;
  showErrors: boolean;
}) {
  return (
    <SpaceBetween size="l">
      {sections.map((section) => (
        <SpaceBetween key={section.id} size="s">
          <Box variant="h3">{section.title}</Box>
          {section.groups.map((group) => (
            <SpaceBetween key={group.title ?? section.id} size="xs">
              {group.title && <Box variant="h4">{group.title}</Box>}
              <ColumnLayout columns={FIELD_COLUMNS}>
                {group.fields.map((field) => (
                  <StyleFieldInput
                    key={`${field.label} ${hasModes(field.paths[0] ?? '') ? mode : ''}`}
                    field={field}
                    mode={mode}
                    draft={draft}
                    errorText={showErrors ? draft.errorOf(field, mode) : undefined}
                  />
                ))}
              </ColumnLayout>
            </SpaceBetween>
          ))}
        </SpaceBetween>
      ))}
    </SpaceBetween>
  );
}
