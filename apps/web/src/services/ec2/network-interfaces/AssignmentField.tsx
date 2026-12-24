import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

export type AssignmentMode = 'none' | 'auto' | 'custom';

/** The choice of the user, the number for "Auto-assign" and the rows for "Custom". */
export interface AssignmentDraft {
  mode: AssignmentMode;
  count: string;
  values: string[];
}

export interface AssignmentErrors {
  count: string | null;
  values: Array<string | null>;
}

const ROW_GRID = [{ colspan: 8 }, { colspan: 4 }];
const MODES = [
  { value: 'none', label: 'Do not assign' },
  { value: 'auto', label: 'Auto-assign' },
  { value: 'custom', label: 'Custom' },
];

interface AssignmentFieldProps {
  label: string;
  description: string;
  family: 'IPv4' | 'IPv6';
  unit: 'address' | 'prefix';
  placeholder: string;
  draft: AssignmentDraft;
  /** Left out until the form is submitted. */
  errors?: AssignmentErrors;
  /** Says why nothing can be assigned, and turns the choices off. */
  blockedText?: string;
  onChange: (draft: AssignmentDraft) => void;
}

/** What a network interface gets of one kind: nothing, a number that EC2 picks, or named ones. */
export function AssignmentField({
  label,
  description,
  family,
  unit,
  placeholder,
  draft,
  errors,
  blockedText,
  onChange,
}: AssignmentFieldProps) {
  const item = `${family} ${unit}`;
  const countControlId = `${family.toLowerCase()}-${unit}-count`;
  return (
    <SpaceBetween size="s">
      <FormField label={label} description={description} constraintText={blockedText}>
        <RadioGroup
          ariaLabel={label}
          value={draft.mode}
          items={MODES.map((mode) => ({
            ...mode,
            disabled: blockedText !== undefined && mode.value !== 'none',
          }))}
          onChange={({ detail }) => onChange({ ...draft, mode: detail.value as AssignmentMode })}
        />
      </FormField>
      {draft.mode === 'auto' && (
        <FormField
          label={`Number of ${item}es`}
          controlId={countControlId}
          errorText={errors?.count}
        >
          <Input
            controlId={countControlId}
            type="number"
            inputMode="numeric"
            value={draft.count}
            onChange={({ detail }) => onChange({ ...draft, count: detail.value })}
          />
        </FormField>
      )}
      {draft.mode === 'custom' &&
        draft.values.map((value, index) => (
          <Grid key={index} gridDefinition={ROW_GRID}>
            <FormField errorText={errors?.values[index]}>
              <Input
                ariaLabel={`${item} ${index + 1}`}
                placeholder={placeholder}
                value={value}
                onChange={({ detail }) =>
                  onChange({
                    ...draft,
                    values: draft.values.map((current, position) =>
                      position === index ? detail.value : current,
                    ),
                  })
                }
              />
            </FormField>
            <Button
              formAction="none"
              ariaLabel={`Remove ${item} ${index + 1}`}
              disabled={draft.values.length === 1}
              onClick={() =>
                onChange({
                  ...draft,
                  values: draft.values.filter((_value, position) => position !== index),
                })
              }
            >
              Remove
            </Button>
          </Grid>
        ))}
      {draft.mode === 'custom' && (
        <Button
          formAction="none"
          onClick={() => onChange({ ...draft, values: [...draft.values, ''] })}
        >
          Add new {unit}
        </Button>
      )}
    </SpaceBetween>
  );
}
