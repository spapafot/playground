import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { FormPanel } from '../components/FormPanel';
import { useListEdits } from '../components/use-list-edits';
import type { HookDecision } from './harness-types';
import {
  FAILURE_MODE_LABELS,
  HOOK_NAME_CONSTRAINT,
  type HookErrors,
  type HookValues,
  MAX_HOOKS,
  NEW_HOOK,
  NEW_HOOK_EVENT_LABELS,
  type NewHookEvent,
  validateHooks,
} from './hook-values';

interface HookFieldsProps {
  hook: HookValues;
  errors: HookErrors | undefined;
  onChange: (changes: Partial<HookValues>) => void;
}

function LabelSelect<Value extends string>({
  label,
  description,
  labels,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  labels: Record<Value, string>;
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <FormField label={label} description={description}>
      <Select
        selectedOption={{ value, label: labels[value] }}
        options={(Object.keys(labels) as Value[]).map((option) => ({
          value: option,
          label: labels[option],
        }))}
        onChange={({ detail }) => onChange(detail.selectedOption.value as Value)}
      />
    </FormField>
  );
}

/** Built without a capture, except for the names that the details page of a harness has too. */
function HookFields({ hook, errors, onChange }: HookFieldsProps) {
  return (
    <ColumnLayout columns={2}>
      <FormField label="Hook name" constraintText={HOOK_NAME_CONSTRAINT} errorText={errors?.name}>
        <Input
          value={hook.name}
          placeholder="Enter hook name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <LabelSelect<NewHookEvent>
        label="Event type"
        labels={NEW_HOOK_EVENT_LABELS}
        value={hook.event}
        onChange={(event) => onChange({ event })}
      />
      <LambdaFunctionField
        value={hook.functionArn}
        errorText={errors?.functionArn}
        description={
          'Choose a function or enter its ARN. It answers {"decision": "allow"} or {"decision": "deny"}.'
        }
        placeholder="Choose or enter an ARN"
        onChange={(functionArn) => onChange({ functionArn })}
      />
      <FormField
        label="Timeout (seconds)"
        description="How long the harness waits for the decision."
        constraintText="From 1 to 900."
        errorText={errors?.timeout}
      >
        <Input
          value={hook.timeout}
          inputMode="numeric"
          onChange={({ detail }) => onChange({ timeout: detail.value })}
        />
      </FormField>
      <LabelSelect<HookDecision>
        label="Failure mode decision"
        description="When the function fails, takes too long or answers something else."
        labels={FAILURE_MODE_LABELS}
        value={hook.failureMode}
        onChange={(failureMode) => onChange({ failureMode })}
      />
    </ColumnLayout>
  );
}

interface AddHookPanelProps {
  hooks: HookValues[];
  onSave: (hooks: HookValues[]) => void;
  onDismiss: () => void;
}

/** "Add lifecycle hooks" with the Lambda functions. Mount it only while it is open. */
export function AddHookPanel({ hooks, onSave, onDismiss }: AddHookPanelProps) {
  const { entries, values, add, change, remove } = useListEdits(hooks);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateHooks(values, hooks);

  function save(): void {
    setHasSubmitted(true);
    if (!errors) onSave(values);
  }

  return (
    <FormPanel header="Add lifecycle hooks" onSave={save} onDismiss={onDismiss}>
      <SpaceBetween size="m">
        <Box color="text-body-secondary">
          {`Add lifecycle hooks to determine when certain actions happen at specified points in the agent loop. You can add a maximum of ${MAX_HOOKS} hooks per Harness.`}
        </Box>
        <CollapsibleSection header="Lambda" count={values.filter(({ kept }) => !kept).length}>
          <SpaceBetween size="l">
            <Box color="text-body-secondary">
              Run your code automatically when lifecycle events occur. AWS Lambda lets you add
              approval steps to your agent without managing servers or infrastructure.
            </Box>
            {/* The other hooks keep their place in the list, but have no fields */}
            {entries.map(
              ({ key, value }, index) =>
                !value.kept && (
                  <SpaceBetween key={key} size="s">
                    <Header
                      variant="h3"
                      actions={
                        <Button
                          formAction="none"
                          iconName="remove"
                          ariaLabel={`Remove Lambda hook ${index + 1}`}
                          onClick={() => remove(key)}
                        />
                      }
                    >
                      {`Hook ${index + 1}`}
                    </Header>
                    <HookFields
                      hook={value}
                      errors={hasSubmitted ? errors?.[index] : undefined}
                      onChange={(changes) => change(key, { ...value, ...changes })}
                    />
                  </SpaceBetween>
                ),
            )}
            <SpaceBetween size="xxs">
              <Button
                formAction="none"
                disabled={values.length >= MAX_HOOKS}
                onClick={() => add(NEW_HOOK)}
              >
                Add Lambda hook
              </Button>
              <Box color="text-body-secondary" fontSize="body-s">
                {`You can add up to ${MAX_HOOKS} hooks across all targets per Harness.`}
              </Box>
            </SpaceBetween>
          </SpaceBetween>
        </CollapsibleSection>
      </SpaceBetween>
    </FormPanel>
  );
}
