import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { lookupStatusProps } from '../components/network-select-status';
import { alarmConditionText, alarmFiresBelow } from './asg-format';
import { useScalingAlarms } from './auto-scaling-groups-queries';
import type { ScalingAlarmOption } from './auto-scaling-groups-types';
import {
  MAX_STEP_COUNT,
  withAddedStep,
  withAlarm,
  withoutStep,
  type AlarmPolicyDraft,
  type AlarmPolicyErrors,
  type AlarmPolicyType,
  type CapacityUnit,
  type ScalingAction,
  type StepDraft,
} from './scaling-policy-forms';
import { DEFAULT_WARMUP_TEXT, SecondsInput } from './TargetTrackingFields';

const ACTION_OPTIONS: Array<{ value: ScalingAction; label: string }> = [
  { value: 'add', label: 'Add' },
  { value: 'remove', label: 'Remove' },
  { value: 'set', label: 'Set to' },
];
const UNIT_OPTIONS: Array<{ value: CapacityUnit; label: string }> = [
  { value: 'capacity-units', label: 'capacity units' },
  { value: 'percent', label: 'percent of group' },
];
const NO_LOWER_BOUND = '-infinity';
const NO_UPPER_BOUND = '+infinity';

interface FieldsProps {
  draft: AlarmPolicyDraft;
  errors: AlarmPolicyErrors;
  onChange: (draft: AlarmPolicyDraft) => void;
}

function AlarmField({
  draft,
  errors,
  onChange,
  otherAlarmNames,
}: FieldsProps & { otherAlarmNames: readonly string[] }) {
  const alarms = useScalingAlarms();
  const findAlarm = (name: string | null | undefined) =>
    alarms.data?.find((alarm) => alarm.alarmName === name);
  const options: SelectProps.Option[] = (alarms.data ?? []).map((alarm) => ({
    value: alarm.alarmName,
    label: alarm.alarmName,
    description: alarmConditionText(alarm),
  }));
  const selected = findAlarm(draft.alarmName);

  return (
    <SpaceBetween size="xxs">
      <FormField
        label="CloudWatch alarm"
        description="Choose an alarm that can scale capacity whenever its state changes to In alarm."
        constraintText={
          selected ? `Breaches the alarm threshold: ${alarmConditionText(selected)}` : undefined
        }
        errorText={errors.alarmName}
        secondaryControl={
          <Button
            iconName="refresh"
            ariaLabel="Refresh CloudWatch alarms"
            formAction="none"
            onClick={() => void alarms.refetch()}
          />
        }
      >
        <Select
          placeholder="Select an alarm"
          filteringType="auto"
          empty="No CloudWatch alarms"
          options={options}
          selectedOption={options.find((option) => option.value === draft.alarmName) ?? null}
          onChange={({ detail }) => {
            const alarm = findAlarm(detail.selectedOption.value);
            if (alarm) onChange(withAlarm(draft, alarm));
          }}
          {...lookupStatusProps(alarms, 'Loading CloudWatch alarms')}
        />
      </FormField>
      {otherAlarmNames.length > 0 && (
        <Box color="text-body-secondary">
          Other alarms also run this policy: {otherAlarmNames.join(', ')}. An edit leaves them as
          they are.
        </Box>
      )}
      <RouterLink href={cloudwatchPaths.createAlarm}>Create a CloudWatch alarm</RouterLink>
    </SpaceBetween>
  );
}

function ActionSelect({ draft, onChange }: Omit<FieldsProps, 'errors'>) {
  return (
    <Select
      ariaLabel="Action"
      options={ACTION_OPTIONS}
      selectedOption={ACTION_OPTIONS.find((option) => option.value === draft.action) ?? null}
      onChange={({ detail }) =>
        onChange({ ...draft, action: detail.selectedOption.value as ScalingAction })
      }
    />
  );
}

function UnitSelect({ draft, onChange }: Omit<FieldsProps, 'errors'>) {
  // A group is set to a number of capacity units, never to a percentage
  if (draft.action === 'set') return <Box variant="span">capacity units</Box>;
  return (
    <Select
      ariaLabel="Unit"
      options={UNIT_OPTIONS}
      selectedOption={UNIT_OPTIONS.find((option) => option.value === draft.unit) ?? null}
      onChange={({ detail }) =>
        onChange({ ...draft, unit: detail.selectedOption.value as CapacityUnit })
      }
    />
  );
}

interface StepFieldProps extends FieldsProps {
  index: number;
  metricName: string;
  isBelow: boolean;
}

function StepField({ draft, errors, onChange, index, metricName, isBelow }: StepFieldProps) {
  const step = draft.steps[index];
  if (!step) return null;
  const isFirst = index === 0;
  const name = `Step ${index + 1}`;
  const lowerBound = isFirst ? draft.lowestBound : (draft.steps[index - 1]?.upperBound ?? '');

  function changeStep(changes: Partial<StepDraft>) {
    onChange({
      ...draft,
      steps: draft.steps.map((item, position) =>
        position === index ? { ...item, ...changes } : item,
      ),
    });
  }

  return (
    <FormField label={name} errorText={errors.steps[index]} stretch>
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Input
          type="number"
          inputMode="numeric"
          ariaLabel={`${name}: amount`}
          value={step.adjustment}
          onChange={({ detail }) => changeStep({ adjustment: detail.value })}
        />
        <Box variant="span">when</Box>
        <Input
          inputMode="decimal"
          ariaLabel={`${name}: lower bound`}
          placeholder={NO_LOWER_BOUND}
          // The step starts where the one before it ends
          disabled={!isFirst}
          value={lowerBound}
          onChange={({ detail }) => onChange({ ...draft, lowestBound: detail.value })}
        />
        <Box variant="span">
          {isBelow ? '<' : '<='} {metricName} {isBelow ? '<=' : '<'}
        </Box>
        <Input
          inputMode="decimal"
          ariaLabel={`${name}: upper bound`}
          placeholder={NO_UPPER_BOUND}
          value={step.upperBound}
          onChange={({ detail }) => changeStep({ upperBound: detail.value })}
        />
        {draft.steps.length > 1 && (
          <Button
            iconName="close"
            variant="icon"
            ariaLabel={`Remove step ${index + 1}`}
            formAction="none"
            onClick={() => onChange(withoutStep(draft, step.key))}
          />
        )}
      </SpaceBetween>
    </FormField>
  );
}

function StepFields({
  draft,
  errors,
  onChange,
  alarm,
}: FieldsProps & { alarm: ScalingAlarmOption }) {
  const hasOpenEnd = draft.lowestBound === '' || draft.steps.at(-1)?.upperBound === '';
  const isFull = draft.steps.length >= MAX_STEP_COUNT;
  return (
    <SpaceBetween size="m">
      {draft.steps.map((step, index) => (
        <StepField
          key={step.key}
          draft={draft}
          errors={errors}
          onChange={onChange}
          index={index}
          metricName={alarm.metricName ?? 'metric'}
          isBelow={alarmFiresBelow(alarm)}
        />
      ))}
      <Button
        formAction="none"
        disabled={isFull || !hasOpenEnd}
        disabledReason={
          isFull
            ? `A policy has at most ${MAX_STEP_COUNT} steps.`
            : 'Leave the outer bound of the first or the last step empty to add a step.'
        }
        onClick={() => onChange(withAddedStep(draft))}
      >
        Add step
      </Button>
    </SpaceBetween>
  );
}

interface AlarmPolicyFieldsProps extends FieldsProps {
  type: AlarmPolicyType;
  /** The name identifies the policy, so an edit keeps it. */
  isNameFixed: boolean;
  /** More alarms that run the policy than the one in the form. */
  otherAlarmNames: readonly string[];
}

/** The settings of a simple or step scaling policy, which a CloudWatch alarm runs. */
export function AlarmPolicyFields({
  type,
  draft,
  errors,
  isNameFixed,
  otherAlarmNames,
  onChange,
}: AlarmPolicyFieldsProps) {
  const alarms = useScalingAlarms();
  const alarm = alarms.data?.find((option) => option.alarmName === draft.alarmName);
  const isSimple = type === 'SimpleScaling';
  const isPercent = draft.unit === 'percent' && draft.action !== 'set';

  return (
    <SpaceBetween size="l">
      <FormField label="Scaling policy name" errorText={errors.policyName}>
        <Input
          value={draft.policyName}
          disabled={isNameFixed}
          onChange={({ detail }) => onChange({ ...draft, policyName: detail.value })}
        />
      </FormField>
      <AlarmField
        draft={draft}
        errors={errors}
        otherAlarmNames={otherAlarmNames}
        onChange={onChange}
      />
      <FormField label="Take the action" errorText={errors.adjustment} stretch>
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <ActionSelect draft={draft} onChange={onChange} />
          {isSimple && (
            <Input
              type="number"
              inputMode="numeric"
              ariaLabel="Amount"
              value={draft.adjustment}
              onChange={({ detail }) => onChange({ ...draft, adjustment: detail.value })}
            />
          )}
          <UnitSelect draft={draft} onChange={onChange} />
        </SpaceBetween>
      </FormField>
      {!isSimple &&
        (alarm ? (
          <StepFields draft={draft} errors={errors} onChange={onChange} alarm={alarm} />
        ) : (
          <Box color="text-body-secondary">
            {isNameFixed
              ? 'Choose a CloudWatch alarm to change the steps: they start at its threshold. Without one, their bounds and amounts stay as they are.'
              : 'Choose a CloudWatch alarm to add steps: they start at its threshold.'}
          </Box>
        ))}
      {isPercent && (
        <FormField
          label="Minimum change - optional"
          description={`${draft.action === 'add' ? 'Add' : 'Remove'} at least this many capacity units.`}
          errorText={errors.minAdjustmentMagnitude}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={draft.minAdjustmentMagnitude}
            onChange={({ detail }) => onChange({ ...draft, minAdjustmentMagnitude: detail.value })}
          />
        </FormField>
      )}
      {isSimple ? (
        <FormField
          label="And then wait"
          description="Before another scaling activity can start."
          constraintText="Leave it empty for the default cooldown of the group."
          errorText={errors.cooldown}
        >
          <SecondsInput
            value={draft.cooldown}
            invalid={Boolean(errors.cooldown)}
            onChange={(cooldown) => onChange({ ...draft, cooldown })}
          />
        </FormField>
      ) : (
        <FormField
          label="Instance warmup"
          description="The time a new instance needs before its metrics count."
          constraintText={DEFAULT_WARMUP_TEXT}
          errorText={errors.instanceWarmup}
        >
          <SecondsInput
            value={draft.instanceWarmup}
            invalid={Boolean(errors.instanceWarmup)}
            onChange={(instanceWarmup) => onChange({ ...draft, instanceWarmup })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
