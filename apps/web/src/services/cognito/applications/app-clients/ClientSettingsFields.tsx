import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { AmountWithUnitField } from '../../../../components/AmountWithUnitField';
import type { DurationValue } from '../../../../utils/duration';
import { AUTH_FLOW_OPTIONS } from './app-client-options';
import {
  AUTH_SESSION_CONSTRAINT,
  type ClientSettingsErrors,
  type ClientSettingsFormState,
  TOKEN_UNITS,
  VALIDITY_RANGES,
  type ValidityField,
} from './client-settings-form';

interface ClientSettingsFieldsProps {
  state: ClientSettingsFormState;
  /** Shown once the form was submitted. */
  errors: ClientSettingsErrors;
  /** Flows that only a client from elsewhere has, see otherAuthFlows. */
  otherFlows?: readonly string[];
  onChange: (changes: Partial<ClientSettingsFormState>) => void;
}

const OTHER_FLOW_TEXT = 'An older flow that new app clients do not offer.';

const VALIDITY_LABELS: Record<ValidityField, string> = {
  refreshToken: 'Refresh token expiration',
  accessToken: 'Access token expiration',
  idToken: 'ID token expiration',
};

export function AuthFlowsField({
  value,
  otherFlows = [],
  errorText,
  onChange,
}: {
  value: readonly string[];
  otherFlows?: readonly string[];
  errorText?: string;
  onChange: (flows: string[]) => void;
}) {
  const options: { value: string; label: string; description?: string }[] = [
    ...AUTH_FLOW_OPTIONS,
    ...otherFlows.map((flow) => ({ value: flow, label: flow, description: OTHER_FLOW_TEXT })),
  ];

  function toggle(flow: string, checked: boolean): void {
    const others = value.filter((selected) => selected !== flow);
    // Keep the console's order whatever the click order
    const next = checked ? [...others, flow] : others;
    onChange(options.map((option) => option.value).filter((option) => next.includes(option)));
  }

  return (
    <FormField
      label="Authentication flows"
      description="Choose the authentication flows that your app client supports."
      errorText={errorText}
    >
      <SpaceBetween size="xs">
        {options.map((option) => (
          <Checkbox
            key={option.value}
            checked={value.includes(option.value)}
            description={option.description}
            onChange={({ detail }) => toggle(option.value, detail.checked)}
          >
            {option.label}
          </Checkbox>
        ))}
      </SpaceBetween>
    </FormField>
  );
}

/** Authentication flows, token expirations and the two security toggles of an app client. */
export function ClientSettingsFields({
  state,
  errors,
  otherFlows,
  onChange,
}: ClientSettingsFieldsProps) {
  function validityField(field: ValidityField) {
    const duration = state[field];
    const update = (next: DurationValue) => onChange({ [field]: next });
    return (
      <AmountWithUnitField
        label={VALIDITY_LABELS[field]}
        constraintText={VALIDITY_RANGES[field].constraint}
        errorText={errors[field]}
        amount={duration.amount}
        onAmountChange={(amount) => update({ ...duration, amount })}
        unit={{
          value: duration.unit,
          options: TOKEN_UNITS,
          onChange: (unit) => update({ ...duration, unit }),
        }}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <AuthFlowsField
        value={state.explicitAuthFlows}
        otherFlows={otherFlows}
        errorText={errors.explicitAuthFlows}
        onChange={(explicitAuthFlows) => onChange({ explicitAuthFlows })}
      />
      <AmountWithUnitField
        label="Authentication flow session duration"
        description="How long a user has to complete each authentication challenge."
        constraintText={AUTH_SESSION_CONSTRAINT}
        errorText={errors.authSessionMinutes}
        amount={state.authSessionMinutes}
        onAmountChange={(authSessionMinutes) => onChange({ authSessionMinutes })}
        unit="minutes"
      />
      {validityField('refreshToken')}
      {validityField('accessToken')}
      {validityField('idToken')}
      <FormField label="Advanced security configurations">
        <SpaceBetween size="xs">
          <Checkbox
            checked={state.enableTokenRevocation}
            description="Your app can revoke a refresh token and the access and ID tokens it issued."
            onChange={({ detail }) => onChange({ enableTokenRevocation: detail.checked })}
          >
            Enable token revocation
          </Checkbox>
          <Checkbox
            checked={state.preventUserExistenceErrors}
            description="Sign-in and password recovery answer with a generic error instead of saying that a user does not exist."
            onChange={({ detail }) => onChange({ preventUserExistenceErrors: detail.checked })}
          >
            Prevent user existence errors
          </Checkbox>
        </SpaceBetween>
      </FormField>
    </SpaceBetween>
  );
}
