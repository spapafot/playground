import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Checkbox from '@cloudscape-design/components/checkbox';

import type { RiskAction, RiskResponse } from '../security-types';
import { NotificationFieldset } from './NotificationFieldset';
import {
  DEFAULT_RESPONSE,
  hasCustomResponses,
  type NotificationFields,
  notifiesUsers,
  type RiskSettingsErrors,
  type RiskSettingsFormValue,
} from './risk-settings-form';
import {
  COGNITO_DEFAULTS_TEXT,
  RISK_ACTION_DESCRIPTIONS,
  RISK_ACTION_LABELS,
  RISK_ACTIONS,
  RISK_LEVEL_LABELS,
  RISK_LEVELS,
  type RiskLevel,
} from './threat-protection-format';

const ACTION_OPTIONS: SelectProps.Option[] = RISK_ACTIONS.map((action) => ({
  value: action,
  label: RISK_ACTION_LABELS[action],
  description: RISK_ACTION_DESCRIPTIONS[action],
}));

type AdaptiveAuthentication = Pick<RiskSettingsFormValue, RiskLevel | 'notification'>;

interface AdaptiveAuthenticationFieldsProps {
  value: AdaptiveAuthentication;
  errors?: RiskSettingsErrors;
  onChange: (change: Partial<AdaptiveAuthentication>) => void;
}

function ResponseField({
  level,
  response,
  errorText,
  onChange,
}: {
  level: RiskLevel;
  /** Null when the configuration does not name this level. */
  response: RiskResponse | null;
  errorText?: string;
  onChange: (response: RiskResponse) => void;
}) {
  const label = RISK_LEVEL_LABELS[level];
  const { action, notify } = response ?? DEFAULT_RESPONSE;
  return (
    <SpaceBetween size="xs">
      <FormField label={label} errorText={errorText}>
        <Select
          options={ACTION_OPTIONS}
          selectedOption={
            response ? (ACTION_OPTIONS.find((option) => option.value === action) ?? null) : null
          }
          placeholder={COGNITO_DEFAULTS_TEXT}
          onChange={({ detail }) =>
            onChange({ action: detail.selectedOption.value as RiskAction, notify })
          }
        />
      </FormField>
      <Checkbox
        checked={notify}
        ariaLabel={`Notify user of a ${label.toLowerCase()} sign-in`}
        onChange={({ detail }) => onChange({ action, notify: detail.checked })}
      >
        Notify user
      </Checkbox>
    </SpaceBetween>
  );
}

export function AdaptiveAuthenticationFields({
  value,
  errors,
  onChange,
}: AdaptiveAuthenticationFieldsProps) {
  const isCustom = hasCustomResponses(value);

  function chooseMode(mode: string): void {
    const response = mode === 'custom' ? DEFAULT_RESPONSE : null;
    onChange({ lowRisk: response, mediumRisk: response, highRisk: response });
  }

  function changeNotification(change: Partial<NotificationFields>): void {
    onChange({ notification: { ...value.notification, ...change } });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Determine if a user's session has unusual behavior that suggests malicious activity, and choose how Cognito responds to each risk level."
        >
          Adaptive authentication
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Adaptive authentication configuration"
          description="The Cognito defaults block sign-in at all risk levels and don't notify the user."
        >
          <RadioGroup
            ariaLabel="Adaptive authentication configuration"
            value={isCustom ? 'custom' : 'defaults'}
            items={[
              { value: 'defaults', label: COGNITO_DEFAULTS_TEXT },
              { value: 'custom', label: 'Custom' },
            ]}
            onChange={({ detail }) => chooseMode(detail.value)}
          />
        </FormField>
        {isCustom &&
          RISK_LEVELS.map((level) => (
            <ResponseField
              key={level}
              level={level}
              response={value[level]}
              errorText={errors?.levels[level]}
              onChange={(response) => onChange({ [level]: response })}
            />
          ))}
        {isCustom && notifiesUsers(value) && (
          <NotificationFieldset
            value={value.notification}
            errors={errors}
            onChange={changeNotification}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
