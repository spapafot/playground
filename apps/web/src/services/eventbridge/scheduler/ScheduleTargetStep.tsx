import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { JsonEditor } from '../../../components/JsonEditor';
import { OptionalLabel } from '../components/OptionalLabel';
import { TARGET_KIND_LABELS } from '../eventbridge-format';
import type { TargetKind } from '../eventbridge-types';
import { EcsTaskFields } from '../targets/EcsTaskFields';
import { TargetResourceField } from '../targets/TargetResourceField';
import { FirehoseTargetAlert } from './FirehoseTargetAlert';
import {
  EMPTY_SCHEDULE_TARGET,
  isFifoTarget,
  SCHEDULE_TARGET_KINDS,
  type ScheduleTargetDraft,
  type ScheduleTargetErrors,
  takesJsonInput,
} from './schedule-target-model';

interface KindText {
  /** The operation the schedule calls, as the console names its targets. */
  operation: string;
  /** Missing for targets that take no input. */
  inputLabel?: string;
}

const KIND_TEXTS: Record<(typeof SCHEDULE_TARGET_KINDS)[number] | 'firehose', KindText> = {
  lambda: { operation: 'Invoke', inputLabel: 'Payload' },
  sqs: { operation: 'SendMessage', inputLabel: 'Message body' },
  sns: { operation: 'Publish', inputLabel: 'Message' },
  states: { operation: 'StartExecution', inputLabel: 'Input' },
  events: { operation: 'PutEvents', inputLabel: 'Event detail' },
  kinesis: { operation: 'PutRecord', inputLabel: 'Record data' },
  firehose: { operation: 'PutRecord', inputLabel: 'Record data' },
  ecs: { operation: 'RunTask' },
  'aws-sdk': { operation: 'Any operation of an AWS service', inputLabel: 'Input' },
};

const INPUT_ROWS = 4;
const INPUT_EDITOR_HEIGHT_PX = 160;

function toKindOption(kind: keyof typeof KIND_TEXTS) {
  return {
    value: kind as string,
    label: TARGET_KIND_LABELS[kind],
    description: KIND_TEXTS[kind].operation,
  };
}

const KIND_OPTIONS = SCHEDULE_TARGET_KINDS.map(toKindOption);

interface ScheduleTargetStepProps {
  target: ScheduleTargetDraft;
  errors: ScheduleTargetErrors;
  onChange: (target: ScheduleTargetDraft) => void;
}

function TargetInputField({ target, errors, onChange }: ScheduleTargetStepProps) {
  const text = KIND_TEXTS[target.kind as keyof typeof KIND_TEXTS] as KindText | undefined;
  const label = text?.inputLabel;
  if (!label) return null;
  const isJson = takesJsonInput(target.kind);
  return (
    <FormField
      label={target.kind === 'events' ? label : <OptionalLabel>{label}</OptionalLabel>}
      description="You can use <aws.scheduler.schedule-arn>, <aws.scheduler.scheduled-time>, <aws.scheduler.execution-id> and <aws.scheduler.attempt-number>."
      errorText={isJson ? undefined : errors.input}
      stretch
    >
      {isJson ? (
        <JsonEditor
          ariaLabel={label}
          value={target.input}
          height={INPUT_EDITOR_HEIGHT_PX}
          errorText={errors.input}
          onChange={(input) => onChange({ ...target, input })}
        />
      ) : (
        <Textarea
          ariaLabel={label}
          value={target.input}
          rows={INPUT_ROWS}
          onChange={({ detail }) => onChange({ ...target, input: detail.value })}
        />
      )}
    </FormField>
  );
}

function AwsApiFields({ target, errors, onChange }: ScheduleTargetStepProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Service"
        description="The name the AWS SDK uses, in lower case."
        errorText={errors.apiService}
      >
        <Input
          value={target.apiService}
          placeholder="sqs"
          onChange={({ detail }) => onChange({ ...target, apiService: detail.value })}
        />
      </FormField>
      <FormField
        label="API operation"
        description="In camel case. Operations that only read data are not supported."
        errorText={errors.apiOperation}
      >
        <Input
          value={target.apiOperation}
          placeholder="sendMessage"
          onChange={({ detail }) => onChange({ ...target, apiOperation: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function EventFields({ target, errors, onChange }: ScheduleTargetStepProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Detail type" errorText={errors.eventDetailType}>
        <Input
          value={target.eventDetailType}
          onChange={({ detail }) => onChange({ ...target, eventDetailType: detail.value })}
        />
      </FormField>
      <FormField label="Source" errorText={errors.eventSource}>
        <Input
          value={target.eventSource}
          placeholder="my.application"
          onChange={({ detail }) => onChange({ ...target, eventSource: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

export function ScheduleTargetStep(props: ScheduleTargetStepProps) {
  const { target, errors, onChange } = props;
  const { kind } = target;
  // Only a schedule that another tool made has a Firehose stream
  const kindOptions =
    kind === 'firehose' ? [...KIND_OPTIONS, toKindOption('firehose')] : KIND_OPTIONS;
  return (
    <Container header={<Header variant="h2">Target detail</Header>}>
      <SpaceBetween size="l">
        <FormField label="Target API" errorText={errors.kind}>
          <Select
            selectedOption={kindOptions.find(({ value }) => value === kind) ?? null}
            options={kindOptions}
            placeholder="Choose a target"
            onChange={({ detail }) =>
              onChange({
                ...EMPTY_SCHEDULE_TARGET,
                kind: detail.selectedOption.value as TargetKind,
              })
            }
          />
        </FormField>
        {kind === 'aws-sdk' && <AwsApiFields {...props} />}
        {kind && kind !== 'aws-sdk' && (
          <TargetResourceField
            kind={kind}
            value={target.arn}
            errorText={errors.arn}
            onChange={(arn) => onChange({ ...target, arn })}
          />
        )}
        {kind === 'firehose' && <FirehoseTargetAlert />}
        {isFifoTarget(target) && (
          <FormField
            label="Message group ID"
            description="Messages of one group are delivered in order."
            errorText={errors.messageGroupId}
          >
            <Input
              value={target.messageGroupId}
              onChange={({ detail }) => onChange({ ...target, messageGroupId: detail.value })}
            />
          </FormField>
        )}
        {kind === 'kinesis' && (
          <FormField
            label="Partition key"
            description="Decides which shard receives the record."
            errorText={errors.partitionKey}
          >
            <Input
              value={target.partitionKey}
              onChange={({ detail }) => onChange({ ...target, partitionKey: detail.value })}
            />
          </FormField>
        )}
        {kind === 'events' && <EventFields {...props} />}
        {kind === 'ecs' && (
          <EcsTaskFields
            value={target.ecsTask}
            errors={errors.ecsTask ?? {}}
            onChange={(ecsTask) => onChange({ ...target, ecsTask })}
          />
        )}
        <TargetInputField {...props} />
      </SpaceBetween>
    </Container>
  );
}
