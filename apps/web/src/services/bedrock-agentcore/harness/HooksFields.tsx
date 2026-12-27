import Autosuggest from '@cloudscape-design/components/autosuggest';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { EntryList } from '../components/EntryList';
import type { HarnessHookEvent, HookDecision } from './harness-types';
import {
  type HookTargetOptionsQuery,
  useEventBusOptions,
  useTopicOptions,
} from './hook-target-options';
import {
  FAILURE_MODE_LABELS,
  HOOK_EVENT_LABELS,
  HOOK_NAME_CONSTRAINT,
  HOOK_TARGET_LABELS,
  type HookErrors,
  type HookTargetType,
  type HookValues,
  MAX_HOOKS,
  NEW_HOOK,
} from './hook-values';

interface HookFieldsProps {
  hook: HookValues;
  errors: HookErrors | undefined;
  onChange: (changes: Partial<HookValues>) => void;
}

interface TargetFieldProps {
  value: string;
  errorText: string | undefined;
  onChange: (arn: string) => void;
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
        onChange={({ detail }) => {
          // Choosing the same one again must not reset what depends on it
          if (detail.selectedOption.value !== value) onChange(detail.selectedOption.value as Value);
        }}
      />
    </FormField>
  );
}

function ResourceField({
  label,
  description,
  value,
  errorText,
  onChange,
  query,
}: TargetFieldProps & { label: string; description: string; query: HookTargetOptionsQuery }) {
  return (
    <FormField label={label} description={description} errorText={errorText}>
      <Autosuggest
        value={value}
        options={query.data ?? []}
        statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
        loadingText="Loading"
        errorText="The list could not be loaded. Enter the ARN instead."
        empty="Nothing found"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder="Choose or enter an ARN"
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

function TopicField(props: TargetFieldProps) {
  return (
    <ResourceField
      {...props}
      label={HOOK_TARGET_LABELS.SNS}
      description="Choose a topic or enter its ARN."
      query={useTopicOptions()}
    />
  );
}

function EventBusField(props: TargetFieldProps) {
  return (
    <ResourceField
      {...props}
      label={HOOK_TARGET_LABELS.EVENT_BRIDGE}
      description="Choose an event bus or enter its ARN."
      query={useEventBusOptions()}
    />
  );
}

function TargetField({ hook, errors, onChange }: HookFieldsProps) {
  const field = {
    value: hook.arn,
    errorText: errors?.arn,
    onChange: (arn: string) => onChange({ arn }),
  };
  switch (hook.targetType) {
    case 'LAMBDA':
      return (
        <LambdaFunctionField
          {...field}
          description="Choose a function or enter its ARN."
          placeholder="Choose or enter an ARN"
        />
      );
    case 'SNS':
      return <TopicField {...field} />;
    case 'EVENT_BRIDGE':
      return <EventBusField {...field} />;
  }
}

function HookFields(props: HookFieldsProps) {
  const { hook, errors, onChange } = props;
  return (
    <ColumnLayout columns={2}>
      <FormField label="Hook name" constraintText={HOOK_NAME_CONSTRAINT} errorText={errors?.name}>
        <Input
          value={hook.name}
          placeholder="Enter hook name"
          onChange={({ detail }) => onChange({ name: detail.value })}
        />
      </FormField>
      <LabelSelect<HarnessHookEvent>
        label="Event"
        labels={HOOK_EVENT_LABELS}
        value={hook.event}
        onChange={(event) => onChange({ event })}
      />
      <LabelSelect<HookTargetType>
        label="Target type"
        labels={HOOK_TARGET_LABELS}
        value={hook.targetType}
        // The ARN is of another service then
        onChange={(targetType) => onChange({ targetType, arn: '' })}
      />
      <TargetField {...props} />
      {hook.targetType === 'LAMBDA' && (
        <FormField
          label="Function timeout"
          constraintText="In seconds, from 1 to 900."
          errorText={errors?.timeout}
        >
          <Input
            value={hook.timeout}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ timeout: detail.value })}
          />
        </FormField>
      )}
      {hook.targetType === 'LAMBDA' && (
        <LabelSelect<HookDecision>
          label="Without a decision"
          description="When the function fails, takes too long or answers something else."
          labels={FAILURE_MODE_LABELS}
          value={hook.failureMode}
          onChange={(failureMode) => onChange({ failureMode })}
        />
      )}
    </ColumnLayout>
  );
}

/** Built without a capture: what the harness calls before and after its steps. */
export function HooksFields({
  hooks,
  errors,
  onChange,
}: {
  hooks: HookValues[];
  errors: HookErrors[] | undefined;
  onChange: (hooks: HookValues[]) => void;
}) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'A Lambda function decides about a step with {"decision": "allow"} or {"decision": "deny"}. Topics and event buses only get the event. The emulator runs the functions but sends nothing to topics and event buses.'
          }
        >
          Hooks
        </Header>
      }
    >
      <EntryList
        entries={hooks}
        noun="hook"
        newEntry={NEW_HOOK}
        maxEntries={MAX_HOOKS}
        onChange={onChange}
      >
        {(hook, index, update) => (
          <HookFields hook={hook} errors={errors?.[index]} onChange={update} />
        )}
      </EntryList>
    </Container>
  );
}
