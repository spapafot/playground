import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { ResourceArnField } from '../../components/ResourceArnField';
import { resourceName } from '../../resource-links';
import { OptionalLabel } from '../OptionalLabel';
import type { CreatePushTriggerInput } from '../trigger-types';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

const RULE_ARN_PATTERN = /^arn:aws:iot:[a-z0-9-]+:\d{12}:rule\/\w{1,128}$/;
const RULE_NAME_PATTERN = /^\w{1,128}$/;
const QUERY_ROWS = 3;

interface IotRuleDraft {
  intent: 'new' | 'existing';
  ruleArn: string;
  name: string;
  description: string;
  sql: string;
}

function validate(draft: IotRuleDraft): Partial<Record<keyof IotRuleDraft, string>> {
  if (draft.intent === 'existing') {
    return RULE_ARN_PATTERN.test(draft.ruleArn)
      ? {}
      : { ruleArn: 'Enter the ARN of an AWS IoT rule.' };
  }
  const errors: Partial<Record<keyof IotRuleDraft, string>> = {};
  if (!RULE_NAME_PATTERN.test(draft.name)) {
    errors.name = 'Enter up to 128 letters, digits and underscores.';
  }
  if (!draft.sql.trim()) errors.sql = 'Enter a rule query statement.';
  return errors;
}

function toInput(draft: IotRuleDraft): CreatePushTriggerInput {
  if (draft.intent === 'existing') return { source: 'iot', rule: { ruleArn: draft.ruleArn } };
  return {
    source: 'iot',
    rule: {
      newRule: {
        name: draft.name,
        description: draft.description || undefined,
        sql: draft.sql.trim(),
      },
    },
  };
}

/** A custom AWS IoT rule whose action invokes the function. */
export function IotSourceForm({ onSubmit }: SourceFormProps) {
  const [draft, setDraft] = useState<IotRuleDraft>({
    intent: 'new',
    ruleArn: '',
    name: '',
    description: '',
    sql: '',
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validate(draft) : {};
  const change = (changes: Partial<IotRuleDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(): void {
    setIsSubmitted(true);
    if (Object.values(validate(draft)).some(Boolean)) return;
    const name = draft.intent === 'new' ? draft.name : resourceName(draft.ruleArn);
    onSubmit({ kind: 'push', input: toInput(draft) }, name);
  }

  return (
    <SourceFormFrame note={permissionNote('AWS IoT')} onSubmit={submit}>
      <FormField label="Rule" description="Pick an existing rule, or create a new one.">
        <RadioGroup
          value={draft.intent}
          items={[
            { value: 'new', label: 'Create a new rule' },
            { value: 'existing', label: 'Existing rules' },
          ]}
          onChange={({ detail }) => change({ intent: detail.value as IotRuleDraft['intent'] })}
        />
      </FormField>
      {draft.intent === 'existing' && (
        <ResourceArnField
          type="iot-rules"
          label="Existing rules"
          description="The function is added to the actions of the rule."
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
            constraintText="Letters, digits and underscores."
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
            label="Rule query statement"
            description="Enter a query statement to filter the MQTT messages that invoke the function."
            constraintText="e.g. SELECT * FROM 'iot/topic'"
            errorText={errors.sql}
            stretch
          >
            <Textarea
              value={draft.sql}
              rows={QUERY_ROWS}
              ariaLabel="Rule query statement"
              onChange={({ detail }) => change({ sql: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SourceFormFrame>
  );
}
