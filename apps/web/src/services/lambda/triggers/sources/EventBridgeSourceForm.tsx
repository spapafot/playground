import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { getJsonErrorText } from '../../../../utils/json';
import { ResourceArnField } from '../../components/ResourceArnField';
import { OptionalLabel } from '../OptionalLabel';
import type { CreatePushTriggerInput } from '../trigger-types';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

const RULE_ARN_PATTERN = /^arn:aws:events:.+:rule\/.+/;
const RULE_NAME_PATTERN = /^[.\-_A-Za-z0-9]{1,64}$/;
const SCHEDULE_PATTERN = /^(rate|cron)\(.+\)$/;
const DEFAULT_PATTERN = '{\n  "source": ["my.application"]\n}';

interface RuleDraft {
  intent: 'new' | 'existing';
  ruleArn: string;
  name: string;
  description: string;
  type: 'pattern' | 'schedule';
  eventPattern: string;
  scheduleExpression: string;
}

function validate(draft: RuleDraft): Partial<Record<keyof RuleDraft, string>> {
  if (draft.intent === 'existing') {
    return RULE_ARN_PATTERN.test(draft.ruleArn)
      ? {}
      : { ruleArn: 'Enter the ARN of an EventBridge rule.' };
  }
  const errors: Partial<Record<keyof RuleDraft, string>> = {};
  if (!RULE_NAME_PATTERN.test(draft.name)) {
    errors.name = 'Enter up to 64 letters, digits, dots, hyphens and underscores.';
  }
  if (draft.type === 'schedule' && !SCHEDULE_PATTERN.test(draft.scheduleExpression.trim())) {
    errors.scheduleExpression = 'Enter a rate(...) or cron(...) expression.';
  }
  if (draft.type === 'pattern') {
    errors.eventPattern = draft.eventPattern.trim()
      ? getJsonErrorText(draft.eventPattern)
      : 'Enter an event pattern.';
  }
  return errors;
}

function toInput(draft: RuleDraft): CreatePushTriggerInput {
  if (draft.intent === 'existing') {
    return { source: 'eventbridge', rule: { ruleArn: draft.ruleArn } };
  }
  return {
    source: 'eventbridge',
    rule: {
      newRule: {
        name: draft.name,
        description: draft.description || undefined,
        ...(draft.type === 'pattern'
          ? { eventPattern: draft.eventPattern }
          : { scheduleExpression: draft.scheduleExpression.trim() }),
      },
    },
  };
}

export function EventBridgeSourceForm({ onSubmit }: SourceFormProps) {
  const [draft, setDraft] = useState<RuleDraft>({
    intent: 'new',
    ruleArn: '',
    name: '',
    description: '',
    type: 'pattern',
    eventPattern: DEFAULT_PATTERN,
    scheduleExpression: '',
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validate(draft) : {};
  const change = (changes: Partial<RuleDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(): void {
    setIsSubmitted(true);
    if (Object.values(validate(draft)).some(Boolean)) return;
    const name =
      draft.intent === 'new' ? draft.name : draft.ruleArn.slice(draft.ruleArn.lastIndexOf('/') + 1);
    onSubmit({ kind: 'push', input: toInput(draft) }, name);
  }

  return (
    <SourceFormFrame
      note={permissionNote('Amazon EventBridge (CloudWatch Events)')}
      onSubmit={submit}
    >
      <FormField label="Rule" description="Pick an existing rule, or create a new one.">
        <RadioGroup
          value={draft.intent}
          items={[
            { value: 'new', label: 'Create a new rule' },
            { value: 'existing', label: 'Existing rules' },
          ]}
          onChange={({ detail }) => change({ intent: detail.value as RuleDraft['intent'] })}
        />
      </FormField>
      {draft.intent === 'existing' && (
        <ResourceArnField
          type="rules"
          label="Existing rules"
          errorText={errors.ruleArn}
          value={draft.ruleArn}
          onChange={(ruleArn) => change({ ruleArn })}
        />
      )}
      {draft.intent === 'new' && (
        <SpaceBetween size="l">
          <FormField
            label="Rule name"
            description="Enter a name to uniquely identify your rule."
            errorText={errors.name}
          >
            <Input
              value={draft.name}
              ariaLabel="Rule name"
              onChange={({ detail }) => change({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={<OptionalLabel text="Rule description" />}
            description="Provide an optional description for your rule."
          >
            <Input
              value={draft.description}
              ariaLabel="Rule description"
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
          <FormField
            label="Rule type"
            description="Trigger your target based on an event pattern, or based on an automated schedule."
          >
            <RadioGroup
              value={draft.type}
              items={[
                { value: 'pattern', label: 'Event pattern' },
                { value: 'schedule', label: 'Schedule expression' },
              ]}
              onChange={({ detail }) => change({ type: detail.value as RuleDraft['type'] })}
            />
          </FormField>
        </SpaceBetween>
      )}
      {draft.intent === 'new' && draft.type === 'pattern' && (
        <FormField
          label="Event pattern"
          description="Events on the default event bus that match the pattern invoke the function."
          errorText={errors.eventPattern}
          stretch
        >
          <JsonEditor
            ariaLabel="Event pattern"
            value={draft.eventPattern}
            onChange={(eventPattern) => change({ eventPattern })}
          />
        </FormField>
      )}
      {draft.intent === 'new' && draft.type === 'schedule' && (
        <FormField
          label="Schedule expression"
          description="Self-trigger your target on an automated schedule using Cron or rate expressions. Cron expressions are in UTC."
          constraintText="e.g. rate(1 day), cron(0 17 ? * MON-FRI *)"
          errorText={errors.scheduleExpression}
        >
          <Input
            value={draft.scheduleExpression}
            ariaLabel="Schedule expression"
            onChange={({ detail }) => change({ scheduleExpression: detail.value })}
          />
        </FormField>
      )}
    </SourceFormFrame>
  );
}
