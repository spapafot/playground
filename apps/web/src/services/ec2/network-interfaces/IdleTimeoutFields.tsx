import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  IDLE_TIMEOUT_FIELDS,
  type IdleTimeoutDraft,
  type IdleTimeoutKey,
} from './idle-timeout-drafts';

interface IdleTimeoutFieldsProps {
  draft: IdleTimeoutDraft;
  errors: Partial<Record<IdleTimeoutKey, string>>;
  onChange: (draft: IdleTimeoutDraft) => void;
}

/** The three fields of "Idle connection tracking timeout", in seconds. */
export function IdleTimeoutFields({ draft, errors, onChange }: IdleTimeoutFieldsProps) {
  return (
    <SpaceBetween size="s">
      {IDLE_TIMEOUT_FIELDS.map(({ key, label, min, max }) => (
        <FormField
          key={key}
          label={label}
          controlId={`idle-timeout-${key}`}
          constraintText={`From ${min} to ${max} seconds.`}
          errorText={errors[key]}
        >
          <Input
            controlId={`idle-timeout-${key}`}
            type="number"
            inputMode="numeric"
            value={draft[key]}
            onChange={({ detail }) => onChange({ ...draft, [key]: detail.value })}
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}
