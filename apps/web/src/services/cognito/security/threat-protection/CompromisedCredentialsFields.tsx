import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Container from '@cloudscape-design/components/container';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { GroupCheckbox } from '../../components/GroupCheckbox';
import type { CompromisedCredentials, CompromisedCredentialsEvent } from '../security-types';
import {
  COGNITO_DEFAULTS_TEXT,
  COMPROMISED_CREDENTIALS_EVENTS,
  EVENT_LABELS,
  RISK_ACTION_LABELS,
} from './threat-protection-format';

const EVENT_DESCRIPTIONS: Record<CompromisedCredentialsEvent, string> = {
  SIGN_IN: 'Users who sign in with their user name and password.',
  SIGN_UP: 'New users who choose a password.',
  PASSWORD_CHANGE: 'Users who change or reset their password.',
};

/** What the Cognito defaults do, as a start for custom settings. */
const CUSTOM_START: CompromisedCredentials = {
  action: 'BLOCK',
  events: COMPROMISED_CREDENTIALS_EVENTS,
};

interface CompromisedCredentialsFieldsProps {
  value: CompromisedCredentials | null;
  eventsError?: string;
  onChange: (value: CompromisedCredentials | null) => void;
}

export function CompromisedCredentialsFields({
  value,
  eventsError,
  onChange,
}: CompromisedCredentialsFieldsProps) {
  function toggleEvent(event: CompromisedCredentialsEvent, isChecked: boolean): void {
    if (!value) return;
    const events = COMPROMISED_CREDENTIALS_EVENTS.filter((other) =>
      other === event ? isChecked : value.events.includes(other),
    );
    onChange({ ...value, events });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Determine if a user's password is on a list of leaked credentials and take action against the risk."
        >
          Compromised credentials
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Compromised credentials configuration">
          <RadioGroup
            ariaLabel="Compromised credentials configuration"
            value={value ? 'custom' : 'defaults'}
            items={[
              { value: 'defaults', label: COGNITO_DEFAULTS_TEXT },
              { value: 'custom', label: 'Custom' },
            ]}
            onChange={({ detail }) => onChange(detail.value === 'custom' ? CUSTOM_START : null)}
          />
        </FormField>
        {value && (
          <FormField
            label="Event detection"
            description="Choose the events that are checked for compromised credentials."
            errorText={eventsError}
          >
            <SpaceBetween size="xs">
              {COMPROMISED_CREDENTIALS_EVENTS.map((event) => (
                <GroupCheckbox
                  key={event}
                  label={EVENT_LABELS[event]}
                  description={EVENT_DESCRIPTIONS[event]}
                  checked={value.events.includes(event)}
                  onChange={(isChecked) => toggleEvent(event, isChecked)}
                />
              ))}
            </SpaceBetween>
          </FormField>
        )}
        {value && (
          <FormField label="Compromised credentials response">
            <RadioGroup
              ariaLabel="Compromised credentials response"
              value={value.action}
              items={[
                {
                  value: 'BLOCK',
                  label: RISK_ACTION_LABELS.BLOCK,
                  description: 'Users must reset their password before they can sign in.',
                },
                {
                  value: 'NO_ACTION',
                  label: RISK_ACTION_LABELS.NO_ACTION,
                  description: 'Cognito only logs the compromised credentials.',
                },
              ]}
              onChange={({ detail }) =>
                onChange({ ...value, action: detail.value === 'BLOCK' ? 'BLOCK' : 'NO_ACTION' })
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
