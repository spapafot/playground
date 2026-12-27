import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { EntryList } from '../components/EntryList';
import type { HarnessHook, HookDecision } from './harness-types';
import {
  describeHook,
  FAILURE_MODE_LABELS,
  HOOK_NAME_CONSTRAINT,
  type HookErrors,
  type HookValues,
  MAX_HOOKS,
  NEW_HOOK,
  NEW_HOOK_EVENT_LABELS,
  type NewHookEvent,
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
        label="Event"
        labels={NEW_HOOK_EVENT_LABELS}
        value={hook.event}
        onChange={(event) => onChange({ event })}
      />
      <LambdaFunctionField
        value={hook.functionArn}
        errorText={errors?.functionArn}
        description="Choose a function or enter its ARN."
        placeholder="Choose or enter an ARN"
        onChange={(functionArn) => onChange({ functionArn })}
      />
      <FormField
        label="Function timeout"
        description="How long the harness waits for the decision."
        constraintText="In seconds, from 1 to 900."
        errorText={errors?.timeout}
      >
        <Input
          value={hook.timeout}
          inputMode="numeric"
          onChange={({ detail }) => onChange({ timeout: detail.value })}
        />
      </FormField>
      <LabelSelect<HookDecision>
        label="Without a decision"
        description="When the function fails, takes too long or answers something else."
        labels={FAILURE_MODE_LABELS}
        value={hook.failureMode}
        onChange={(failureMode) => onChange({ failureMode })}
      />
    </ColumnLayout>
  );
}

function KeptHook({ hook }: { hook: HarnessHook }) {
  return (
    <Box>
      {describeHook(hook)}. The harness keeps this hook, but the emulator{' '}
      {hook.event === 'AFTER_TOOL_CALL'
        ? 'never runs one after a tool call'
        : 'sends nothing to its target'}
      .
    </Box>
  );
}

/** Built without a capture: the functions that decide about the steps of the harness. */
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
            'Lambda functions that decide about a step. They answer {"decision": "allow"} or {"decision": "deny"}.'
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
        {(hook, index, update) =>
          hook.kept ? (
            <KeptHook hook={hook.kept} />
          ) : (
            <HookFields hook={hook} errors={errors?.[index]} onChange={update} />
          )
        }
      </EntryList>
    </Container>
  );
}
