import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';

import type { RuleWizardMode } from './rule-wizard-types';
import {
  isScheduleAllowed,
  type RuleDetailErrors,
  type RuleKind,
  type RuleWizardValues,
} from './rule-wizard-model';

const DESCRIPTION_ROWS = 3;

interface RuleDetailStepProps {
  mode: RuleWizardMode;
  values: RuleWizardValues;
  errors: RuleDetailErrors;
  eventBusNames: string[];
  isLoadingEventBuses: boolean;
  onChange: (changes: Partial<RuleWizardValues>) => void;
}

export function RuleDetailStep({
  mode,
  values,
  errors,
  eventBusNames,
  isLoadingEventBuses,
  onChange,
}: RuleDetailStepProps) {
  const isEditing = mode === 'edit';
  const scheduleAllowed = isScheduleAllowed(values.eventBusName);

  function changeEventBus(eventBusName: string): void {
    // Schedule rules only exist on the default bus, so another bus resets the rule type
    onChange(
      isScheduleAllowed(eventBusName) ? { eventBusName } : { eventBusName, ruleKind: 'pattern' },
    );
  }

  return (
    <Container header={<Header variant="h2">Rule detail</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Name"
          constraintText={
            'Rule names can have 1 to 64 characters. Valid characters are a-z, A-Z, 0-9, ' +
            'periods (.), hyphens (-) and underscores (_).'
          }
          errorText={errors.name}
        >
          <Input
            value={values.name}
            placeholder="Enter rule name"
            disabled={isEditing}
            ariaRequired
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText="Maximum 512 characters."
          errorText={errors.description}
        >
          <Textarea
            value={values.description}
            rows={DESCRIPTION_ROWS}
            onChange={({ detail }) => onChange({ description: detail.value })}
          />
        </FormField>
        <FormField label="Event bus" errorText={errors.eventBusName}>
          <Select
            selectedOption={
              values.eventBusName
                ? { value: values.eventBusName, label: values.eventBusName }
                : null
            }
            options={eventBusNames.map((name) => ({ value: name, label: name }))}
            disabled={isEditing}
            statusType={isLoadingEventBuses ? 'loading' : 'finished'}
            loadingText="Loading event buses"
            empty="No event buses"
            placeholder="Choose an event bus"
            onChange={({ detail }) => changeEventBus(detail.selectedOption.value ?? '')}
          />
        </FormField>
        <Toggle
          checked={values.enabled}
          onChange={({ detail }) => onChange({ enabled: detail.checked })}
        >
          Enable the rule on the selected event bus
        </Toggle>
        <FormField label="Rule type" stretch>
          <Tiles
            value={values.ruleKind}
            columns={2}
            ariaLabel="Rule type"
            items={[
              {
                value: 'pattern',
                label: 'Rule with an event pattern',
                description: 'A rule that runs when an event matches the defined event pattern.',
              },
              {
                value: 'schedule',
                label: 'Schedule',
                description: scheduleAllowed ? (
                  'A rule that runs on a schedule.'
                ) : (
                  <>
                    A rule that runs on a schedule.
                    <br />
                    Only available on the default event bus.
                  </>
                ),
                disabled: !scheduleAllowed,
              },
            ]}
            onChange={({ detail }) => onChange({ ruleKind: detail.value as RuleKind })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
