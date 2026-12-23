import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { PrefixDraft, PrefixErrors, PrefixFamily, PrefixMode } from './prefix-drafts';

const PREFIX_ROW_GRID = [{ colspan: 8 }, { colspan: 4 }];
const PREFIX_PLACEHOLDERS: Record<PrefixFamily, string> = {
  IPv4: '172.31.0.16/28',
  IPv6: '2001:db8:0:0:1::/80',
};
const MODES = [
  { value: 'none', label: 'Do not assign' },
  { value: 'auto', label: 'Auto-assign' },
  { value: 'custom', label: 'Custom' },
];

interface PrefixDelegationFieldProps {
  family: PrefixFamily;
  draft: PrefixDraft;
  /** Left out until the form is submitted. */
  errors?: PrefixErrors;
  onChange: (draft: PrefixDraft) => void;
}

/** "IPv4 prefix delegation" and "IPv6 prefix delegation": a number of prefixes, or named ones. */
export function PrefixDelegationField({
  family,
  draft,
  errors,
  onChange,
}: PrefixDelegationFieldProps) {
  const countControlId = `${family.toLowerCase()}-prefix-count`;
  return (
    <SpaceBetween size="s">
      <FormField
        label={`${family} prefix delegation`}
        description={`The ${family} prefixes to assign to the network interface.`}
      >
        <RadioGroup
          ariaLabel={`${family} prefix delegation`}
          value={draft.mode}
          items={MODES}
          onChange={({ detail }) => onChange({ ...draft, mode: detail.value as PrefixMode })}
        />
      </FormField>
      {draft.mode === 'auto' && (
        <FormField
          label={`Number of ${family} prefixes`}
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
        draft.prefixes.map((prefix, index) => (
          <Grid key={index} gridDefinition={PREFIX_ROW_GRID}>
            <FormField errorText={errors?.prefixes[index]}>
              <Input
                ariaLabel={`${family} prefix ${index + 1}`}
                placeholder={PREFIX_PLACEHOLDERS[family]}
                value={prefix}
                onChange={({ detail }) =>
                  onChange({
                    ...draft,
                    prefixes: draft.prefixes.map((current, position) =>
                      position === index ? detail.value : current,
                    ),
                  })
                }
              />
            </FormField>
            <Button
              formAction="none"
              ariaLabel={`Remove ${family} prefix ${index + 1}`}
              disabled={draft.prefixes.length === 1}
              onClick={() =>
                onChange({
                  ...draft,
                  prefixes: draft.prefixes.filter((_prefix, position) => position !== index),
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
          onClick={() => onChange({ ...draft, prefixes: [...draft.prefixes, ''] })}
        >
          Add new prefix
        </Button>
      )}
    </SpaceBetween>
  );
}
