import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { LambdaFunctionField } from '../../../../components/LambdaFunctionField';
import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../alarm-format';
import { useScalingPolicies, useSnsTopics } from '../alarms-queries';
import type { AlarmState } from '../alarms-types';
import {
  ACTION_KIND_DISPLAY,
  EC2_ACTION_OPTIONS,
  MAX_ACTIONS_PER_STATE,
  OPS_ITEM_CATEGORIES,
  OPS_ITEM_SEVERITY_OPTIONS,
  createActionDraft,
  type AlarmActionDraft,
  type AlarmActionKind,
  type Ec2ActionType,
  type KeptAction,
  type OpsItemSeverity,
} from './alarm-actions-model';

/** Rows beyond five actions per state fail validation; this caps one section for all states. */
const MAX_ACTIONS_PER_KIND = MAX_ACTIONS_PER_STATE * ALARM_STATES.length;
const NO_CATEGORY = '';

const STATE_OPTIONS: SelectProps.Option[] = ALARM_STATES.map((state) => ({
  value: state,
  label: ALARM_STATE_DISPLAY[state].triggerLabel,
}));
const EC2_OPTIONS: SelectProps.Option[] = EC2_ACTION_OPTIONS.map((option) => ({ ...option }));
const SEVERITY_OPTIONS: SelectProps.Option[] = OPS_ITEM_SEVERITY_OPTIONS.map((option) => ({
  ...option,
}));
const CATEGORY_OPTIONS: SelectProps.Option[] = [
  { value: NO_CATEGORY, label: 'No category' },
  ...OPS_ITEM_CATEGORIES.map((category) => ({ value: category, label: category })),
];

function findOption(options: readonly SelectProps.Option[], value: string) {
  return options.find((option) => option.value === value) ?? null;
}

interface AlarmActionsEditorProps {
  drafts: AlarmActionDraft[];
  kinds: readonly AlarmActionKind[];
  /** One error per draft, by index into drafts. */
  errors: Array<string | null>;
  /** EC2 actions are offered only for a metric with an InstanceId dimension. */
  watchesInstance: boolean;
  /** Actions of an edited alarm that the editor doesn't change, which saving keeps. */
  keptActions?: readonly KeptAction[];
  onChange: (drafts: AlarmActionDraft[]) => void;
}

interface ActionRowProps {
  draft: AlarmActionDraft;
  number: number;
  error: string | null;
  onChange: (changes: Partial<AlarmActionDraft>) => void;
  onRemove: () => void;
}

function TopicControl({ draft, number, error, onChange }: Omit<ActionRowProps, 'onRemove'>) {
  const topics = useSnsTopics();
  const options: SelectProps.Option[] = (topics.data ?? []).map((topic) => ({
    value: topic.arn,
    label: topic.name,
    description: topic.arn,
  }));
  return (
    <FormField
      label="Send a notification to the following SNS topic"
      errorText={
        error ?? (topics.error ? `Topics couldn't be loaded: ${topics.error.message}` : '')
      }
    >
      <Select
        selectedOption={findOption(options, draft.target)}
        options={options}
        placeholder="Select an existing SNS topic"
        ariaLabel={`SNS topic ${number}`}
        filteringType="auto"
        statusType={topics.isPending ? 'loading' : 'finished'}
        loadingText="Loading topics"
        empty="No SNS topics. Create a topic in Amazon SNS first."
        onChange={({ detail }) => onChange({ target: detail.selectedOption.value ?? '' })}
      />
    </FormField>
  );
}

function ScalingPolicyControl({
  draft,
  number,
  error,
  onChange,
}: Omit<ActionRowProps, 'onRemove'>) {
  const policies = useScalingPolicies();
  const options: SelectProps.Option[] = (policies.data ?? []).map((policy) => ({
    value: policy.arn,
    label: policy.name,
    description: `Auto Scaling group ${policy.autoScalingGroupName}`,
    tags: policy.policyType ? [policy.policyType] : undefined,
  }));
  return (
    <FormField
      label="Take the following action"
      description="A scaling policy of an EC2 Auto Scaling group."
      errorText={
        error ?? (policies.error ? `Policies couldn't be loaded: ${policies.error.message}` : '')
      }
    >
      <Select
        selectedOption={findOption(options, draft.target)}
        options={options}
        placeholder="Select a scaling policy"
        ariaLabel={`Scaling policy ${number}`}
        filteringType="auto"
        statusType={policies.isPending ? 'loading' : 'finished'}
        loadingText="Loading scaling policies"
        empty="No scaling policies. Add a dynamic scaling policy to an Auto Scaling group first."
        onChange={({ detail }) => onChange({ target: detail.selectedOption.value ?? '' })}
      />
    </FormField>
  );
}

function TargetControl(props: Omit<ActionRowProps, 'onRemove'>): ReactNode {
  const { draft, number, error, onChange } = props;
  if (draft.kind === 'notification') return <TopicControl {...props} />;
  if (draft.kind === 'autoScaling') return <ScalingPolicyControl {...props} />;
  if (draft.kind === 'lambda') {
    return (
      <LambdaFunctionField
        value={draft.target}
        valueAs="arn"
        label="Function"
        ariaLabel={`Lambda function ${number}`}
        errorText={error ?? undefined}
        onChange={(target) => onChange({ target })}
      />
    );
  }
  if (draft.kind === 'ec2') {
    return (
      <FormField label="Take the following action" errorText={error}>
        <Select
          selectedOption={findOption(EC2_OPTIONS, draft.ec2Action)}
          options={EC2_OPTIONS}
          ariaLabel={`EC2 action ${number}`}
          onChange={({ detail }) =>
            onChange({ ec2Action: detail.selectedOption.value as Ec2ActionType })
          }
        />
      </FormField>
    );
  }
  return (
    <SpaceBetween size="s">
      <FormField label="Severity" errorText={error}>
        <Select
          selectedOption={findOption(SEVERITY_OPTIONS, draft.opsItemSeverity)}
          options={SEVERITY_OPTIONS}
          ariaLabel={`OpsItem severity ${number}`}
          onChange={({ detail }) =>
            onChange({ opsItemSeverity: detail.selectedOption.value as OpsItemSeverity })
          }
        />
      </FormField>
      <FormField label="Category - optional">
        <Select
          selectedOption={findOption(CATEGORY_OPTIONS, draft.opsItemCategory)}
          options={CATEGORY_OPTIONS}
          ariaLabel={`OpsItem category ${number}`}
          onChange={({ detail }) =>
            onChange({ opsItemCategory: detail.selectedOption.value ?? '' })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

function ActionRow({ draft, number, error, onChange, onRemove }: ActionRowProps) {
  const title = ACTION_KIND_DISPLAY[draft.kind].title;
  return (
    <ColumnLayout columns={3}>
      <FormField label="Alarm state trigger">
        <Select
          selectedOption={findOption(STATE_OPTIONS, draft.state)}
          options={STATE_OPTIONS}
          ariaLabel={`${title} ${number}: alarm state trigger`}
          onChange={({ detail }) => onChange({ state: detail.selectedOption.value as AlarmState })}
        />
      </FormField>
      <TargetControl draft={draft} number={number} error={error} onChange={onChange} />
      <Box padding={{ top: 'xl' }}>
        <Button ariaLabel={`Remove ${title.toLowerCase()} ${number}`} onClick={onRemove}>
          Remove
        </Button>
      </Box>
    </ColumnLayout>
  );
}

/**
 * The actions of an alarm, one section per action type (built without a capture, from the
 * console's "Configure actions" step).
 */
export function AlarmActionsEditor({
  drafts,
  kinds,
  errors,
  watchesInstance,
  keptActions = [],
  onChange,
}: AlarmActionsEditorProps) {
  function update(index: number, changes: Partial<AlarmActionDraft>): void {
    onChange(
      drafts.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...changes } : draft)),
    );
  }

  function remove(index: number): void {
    onChange(drafts.filter((_draft, draftIndex) => draftIndex !== index));
  }

  // EC2 actions are shown only when they can run, or when there are some to fix
  const shownKinds = kinds.filter(
    (kind) => kind !== 'ec2' || watchesInstance || drafts.some((draft) => draft.kind === 'ec2'),
  );

  return (
    <SpaceBetween size="l">
      {keptActions.length > 0 && (
        <Alert type="info">
          {`This alarm has ${keptActions.length} more ${keptActions.length === 1 ? 'action' : 'actions'} that Playground can't edit, such as Incident Manager response plans. Saving keeps them.`}
        </Alert>
      )}
      {shownKinds.map((kind) => {
        const display = ACTION_KIND_DISPLAY[kind];
        const entries = drafts
          .map((draft, index) => ({ draft, index }))
          .filter((entry) => entry.draft.kind === kind);
        return (
          <Container
            key={kind}
            header={
              <Header variant="h2" description={display.description}>
                {display.title}
              </Header>
            }
          >
            <SpaceBetween size="m">
              {entries.length === 0 && <Box color="text-body-secondary">{display.empty}</Box>}
              {entries.map(({ draft, index }, position) => (
                <ActionRow
                  key={index}
                  draft={draft}
                  number={position + 1}
                  error={errors[index] ?? null}
                  onChange={(changes) => update(index, changes)}
                  onRemove={() => remove(index)}
                />
              ))}
              <Button
                disabled={entries.length >= MAX_ACTIONS_PER_KIND}
                onClick={() => onChange([...drafts, createActionDraft(kind)])}
              >
                {display.addButtonText}
              </Button>
            </SpaceBetween>
          </Container>
        );
      })}
    </SpaceBetween>
  );
}
